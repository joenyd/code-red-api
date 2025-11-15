import * as Y from 'yjs';
import { Socket } from 'socket.io';
import { gameStateManager } from '../managers/game-state.manager';
import { saveDocumentToRedis, loadDocumentFromRedis } from '../redis/persistence';
import { generateRandomID } from '../utils';

/**
 * Socket.io Yjs Sync Provider
 * Handles real-time synchronization of Yjs documents over Socket.io
 */

interface SyncMessage {
    type: 'sync-step-1' | 'sync-step-2' | 'update';
    lobbyID: string;
    update?: Uint8Array;
}

// Track auto-save timers per room
const autoSaveTimers = new Map<string, NodeJS.Timeout>();

/**
 * Initialize Yjs sync for a socket connection
 */
export const initializeYjsSync = (socket: Socket, lobbyID: string): void => {
    const doc = gameStateManager.getRoom(lobbyID);
    
    if (!doc) {
        socket.emit('sync-error', { error: 'Room not found' });
        return;
    }

    // Send initial state to client (sync step 1)
    const stateVector = Y.encodeStateAsUpdate(doc);
    socket.emit('yjs-sync', {
        type: 'sync-step-1',
        lobbyID,
        update: Buffer.from(stateVector).toString('base64')
    });

    // Listen for client updates
    socket.on('yjs-update', async (data: { lobbyID: string; update: string }) => {
        if (data.lobbyID !== lobbyID) {
            return; // Ignore updates for other rooms
        }

        try {
            const update = Buffer.from(data.update, 'base64');
            const roomDoc = gameStateManager.getRoom(lobbyID);
            
            if (!roomDoc) {
                return;
            }

            // Apply update to server document
            Y.applyUpdate(roomDoc, update);

            // Broadcast update to all other clients in the room (except sender)
            socket.to(lobbyID).emit('yjs-update', {
                lobbyID,
                update: data.update
            });

            // Save to Redis (debounced by auto-save)
        } catch (error) {
            console.error('Error applying Yjs update:', error);
        }
    });

    // Handle client requesting full sync
    socket.on('yjs-sync-request', (data: { lobbyID: string }) => {
        if (data.lobbyID !== lobbyID) {
            return;
        }

        const roomDoc = gameStateManager.getRoom(lobbyID);
        if (!roomDoc) {
            return;
        }

        const stateVector = Y.encodeStateAsUpdate(roomDoc);
        socket.emit('yjs-sync', {
            type: 'sync-step-1',
            lobbyID,
            update: Buffer.from(stateVector).toString('base64')
        });
    });
};

/**
 * Setup document observers for a room
 */
export const setupDocumentObservers = (lobbyID: string, doc: Y.Doc): void => {
    // Observe all doc updates and broadcast
    doc.on('update', (update: Uint8Array, origin: any) => {
        // Only broadcast if update didn't come from sync
        if (origin !== 'sync') {
            // This will be handled by socket event listeners
        }
    });

    // Start auto-save to Redis
    const timer = setInterval(async () => {
        await saveDocumentToRedis(lobbyID, doc);
    }, 30000); // Save every 30 seconds

    autoSaveTimers.set(lobbyID, timer);
};

/**
 * Cleanup sync provider for a room
 */
export const cleanupSync = (lobbyID: string): void => {
    const timer = autoSaveTimers.get(lobbyID);
    if (timer) {
        clearInterval(timer);
        autoSaveTimers.delete(lobbyID);
    }
};

/**
 * Create or restore room with Yjs document
 */
export const createOrRestoreRoom = async (socket: Socket, lobbyID: string, maxPlayers: number = 8): Promise<Y.Doc> => {
    // Check if room already exists in memory
    let doc = gameStateManager.getRoom(lobbyID);
    
    if (doc) {
        return doc;
    }

    // Try to restore from Redis
    doc = new Y.Doc();
    const restored = await loadDocumentFromRedis(lobbyID, doc);

    if (restored) {
        // Document restored from Redis
        console.log(`Restored room ${lobbyID} from Redis`);
        // Re-register in game state manager
        (gameStateManager as any).documents.set(lobbyID, doc);
    } else {
        // Create new room
        doc = gameStateManager.createRoom(lobbyID, socket.id, maxPlayers);
        // Save initial state to Redis
        await saveDocumentToRedis(lobbyID, doc);
    }

    // Setup observers
    setupDocumentObservers(lobbyID, doc);

    return doc;
};

/**
 * Broadcast room state change to all clients
 */
export const broadcastRoomState = (
    io: any,
    lobbyID: string,
    eventName: string,
    data: any
): void => {
    io.to(lobbyID).emit(eventName, data);
};

/**
 * Get awareness state for multiplayer cursor/player positions
 */
export const createAwarenessProtocol = (socket: Socket, lobbyID: string): void => {
    // Awareness for real-time player positions/cursors
    socket.on('awareness-update', (data: { 
        lobbyID: string; 
        playerID: string; 
        position: { x: number; y: number };
    }) => {
        if (data.lobbyID !== lobbyID) {
            return;
        }

        // Update player position in Yjs document
        gameStateManager.updatePlayerPosition(
            data.lobbyID, 
            data.playerID, 
            data.position
        );

        // Broadcast to other players
        socket.to(lobbyID).emit('awareness-update', {
            playerID: data.playerID,
            position: data.position
        });
    });
};