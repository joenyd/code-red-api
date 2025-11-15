import { Server, Socket } from 'socket.io';
import { gameStateManager } from '../managers/game-state.manager';
import { 
    initializeYjsSync, 
    createOrRestoreRoom, 
    cleanupSync,
    createAwarenessProtocol
} from '../yjs/sync-provider';
import { 
    saveDocumentToRedis, 
    saveRoomMetadataToRedis 
} from '../redis/persistence';
import { 
    validateSocketData, 
    joinGameValidators, 
    movePlayerValidators, 
    pushBugValidators, 
    fixBugValidators 
} from '../middleware/validators';
import type { PlayerState } from '../types/game-state.types';
import { generateRandomID } from '../utils';

/**
 * Register game-specific socket events with Yjs + Redis integration
 */
export const registerGameEvents = (io: Server, socket: Socket): void => {
    
    socket.on('game:list-rooms', async () => {
        const rooms = gameStateManager.getActiveRooms();
        socket.emit('game:list-rooms', { rooms });
    });

    socket.on('game:get-room', async (data: { lobbyCode: string }) => {
        const { lobbyCode } = data;
        const room = gameStateManager.getRoom(lobbyCode);
        socket.emit('game:get-room', { room });
    });



    const colors = [
        "#F44336", // Red
        "#E91E63", // Pink
        "#9C27B0", // Purple
        "#673AB7", // Deep Purple
        "#3F51B5", // Indigo
        "#2196F3", // Blue
        "#03A9F4", // Light Blue
        "#00BCD4", // Cyan
        "#009688", // Teal
        "#4CAF50", // Green
        "#FF9800", // Orange
        "#FF5722"  // Deep Orange
    ];

    function generateRandomColor(): string {
        return colors[Math.floor(Math.random() * colors.length)]!;
    }

    /**
     * Join game room - Creates/restores Yjs document
     */
    socket.on('game:join', async (data: { 
        lobbyCode?: string;
        name: string;
    }) => {
        const { name } = data;

        let { lobbyCode } = data;

        if (!lobbyCode) {
            lobbyCode = generateRandomID();
        }


        const validation = validateSocketData(data, {
            name: joinGameValidators.name
        });

        if (!validation.valid) {
            socket.emit('game:error', { errors: validation.errors });
            return;
        }

        try {
            // Create or restore Yjs document for this lobby
            const doc = await createOrRestoreRoom(socket, lobbyCode);

            // Join Socket.io room
            socket.join(lobbyCode);

            // Create player state
            const playerState: PlayerState = {
                id: socket.id,
                name,
                color: generateRandomColor(),
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: {
                    bugsFixed: 0,
                    bugsAdded: 0,
                    score: 0
                }
            };

            // Add player to Yjs game state
            const added = gameStateManager.addPlayer(lobbyCode, playerState);

            if (!added) {
                socket.emit('game:error', { error: 'Room is full or does not exist' });
                return;
            }

            // Initialize Yjs sync for this socket
            initializeYjsSync(socket, lobbyCode);

            // Setup awareness protocol for real-time positions
            createAwarenessProtocol(socket, lobbyCode);

            // Get room metadata
            const roomMeta = gameStateManager.getRoomMetadata(lobbyCode);
            
            // Save metadata to Redis
            if (roomMeta) {
                await saveRoomMetadataToRedis(lobbyCode, {
                    playerCount: roomMeta.currentPlayerCount,
                    maxPlayers: roomMeta.maxPlayers,
                    status: roomMeta.status,
                    hostID: roomMeta.hostID,
                    createdAt: roomMeta.createdAt
                });
            }

            // Notify player
            socket.emit('game:joined', {
                lobbyCode,
                playerID: socket.id,
                roomMeta,
                players: gameStateManager.getPlayers(lobbyCode),
                codeStack: gameStateManager.getCodeStack(lobbyCode)
            });

            // Broadcast to others
            socket.to(lobbyCode).emit('game:player-joined', {
                player: socket.id,
                playerCount: roomMeta?.currentPlayerCount
            });

        } catch (error) {
            console.error('Error joining game:', error);
            socket.emit('game:error', { error: 'Failed to join game' });
        }
    });

    /**
     * Leave game room
     */
    socket.on('game:leave', async (data: { lobbyCode: string; playerID: string }) => {
        try {
            const { lobbyCode, playerID } = data;

            // Remove player from Yjs state
            const removed = gameStateManager.removePlayer(lobbyCode, playerID);

            if (removed) {
                // Leave Socket.io room
                socket.leave(lobbyCode);

                // Get updated room metadata
                const roomMeta = gameStateManager.getRoomMetadata(lobbyCode);

                // Broadcast to others
                socket.to(lobbyCode).emit('game:player-left', {
                    playerID,
                    playerCount: roomMeta?.currentPlayerCount
                });

                // If no players left, cleanup after delay
                if (roomMeta && roomMeta.currentPlayerCount === 0) {
                    setTimeout(async () => {
                        const updatedMeta = gameStateManager.getRoomMetadata(lobbyCode);
                        if (updatedMeta && updatedMeta.currentPlayerCount === 0) {
                            // Save final state to Redis
                            const doc = gameStateManager.getRoom(lobbyCode);
                            if (doc) {
                                await saveDocumentToRedis(lobbyCode, doc);
                            }
                            // Cleanup
                            cleanupSync(lobbyCode);
                            gameStateManager.destroyRoom(lobbyCode);
                        }
                    }, 60000); // Wait 1 minute before cleanup
                }
            }

            socket.emit('game:left', { lobbyCode });

        } catch (error) {
            console.error('Error leaving game:', error);
            socket.emit('game:error', { error: 'Failed to leave game' });
        }
    });

    /**
     * Move player (with awareness broadcast)
     */
    socket.on('game:move', (data: {
        lobbyCode: string;
        position: { x: number; y: number };
    }) => {
        const validation = validateSocketData(data, {
            lobbyCode: movePlayerValidators.lobbyID,
            position: movePlayerValidators.position
        });

        if (!validation.valid) {
            socket.emit('game:error', { errors: validation.errors });
            return;
        }

        try {
            const { lobbyCode, position } = data;
            
            // Update position in game state
            gameStateManager.updatePlayerPosition(lobbyCode, socket.id, position);
            
            // Broadcast awareness update to all other players
            socket.to(lobbyCode).emit('awareness-update', {
                playerID: socket.id,
                position
            });
            
            // Also confirm to sender
            socket.emit('awareness-update', {
                playerID: socket.id,
                position
            });
        } catch (error) {
            console.error('Error updating player position:', error);
        }
    });

    // /**
    //  * Push bug to stack (imposter only)
    //  */
    // socket.on('game:push-bug', async (data: {
    //     lobbyCode: string;
    //     playerID: string;
    // }) => {
    //     // Validate input
    //     const validation = validateSocketData(data, pushBugValidators);

    //     if (!validation.valid) {
    //         socket.emit('game:error', { errors: validation.errors });
    //         return;
    //     }

    //     try {
    //         const { lobbyCode, playerID } = data;

    //         // Validate imposter status
    //         const bugValidation = validateBugPush(lobbyCode, playerID);
    //         if (!bugValidation.valid) {
    //             socket.emit('game:error', { error: bugValidation.error });
    //             return;
    //         }

    //         // Generate bug (placeholder for now)
    //         const bug = generateBugForImposter(playerID);

    //         // Push bug to Yjs code stack
    //         const pushed = gameStateManager.pushBug(lobbyCode, bug);

    //         if (pushed) {
    //             // Broadcast bug added (Yjs will also sync)
    //             io.to(lobbyCode).emit('game:bug-pushed', {
    //                 bug,
    //                 stackLength: gameStateManager.getCodeStack(lobbyCode).length
    //             });
    //         }

    //     } catch (error) {
    //         console.error('Error pushing bug:', error);
    //         socket.emit('game:error', { error: 'Failed to push bug' });
    //     }
    // });

    // /**
    //  * Fix bug (any player)
    //  */
    // socket.on('game:fix-bug', async (data: {
    //     lobbyCode: string;
    //     playerID: string;
    //     bugIndex: number;
    // }) => {
    //     // Validate input
    //     const validation = validateSocketData(data, {
    //         lobbyCode: fixBugValidators.lobbyID,
    //         playerID: fixBugValidators.playerID,
    //         bugIndex: fixBugValidators.bugIndex
    //     });

    //     if (!validation.valid) {
    //         socket.emit('game:error', { errors: validation.errors });
    //         return;
    //     }

    //     try {
    //         const { lobbyCode, playerID, bugIndex } = data;

    //         // Fix bug in Yjs state
    //         const fixed = gameStateManager.fixBug(lobbyCode, bugIndex, playerID);

    //         if (fixed) {
    //             const players = gameStateManager.getPlayers(lobbyCode);
    //             const player = players.find(p => p.id === playerID);

    //             // Broadcast bug fixed (Yjs will also sync)
    //             io.to(lobbyCode).emit('game:bug-fixed', {
    //                 bugIndex,
    //                 playerID,
    //                 playerStats: player?.stats,
    //                 stackLength: gameStateManager.getCodeStack(lobbyCode).length
    //             });
    //         } else {
    //             socket.emit('game:error', { error: 'Invalid bug index' });
    //         }

    //     } catch (error) {
    //         console.error('Error fixing bug:', error);
    //         socket.emit('game:error', { error: 'Failed to fix bug' });
    //     }
    // });

    /**
     * Get current game state
     */
    socket.on('game:get-state', (data: { lobbyCode: string }) => {
        try {
            const { lobbyCode } = data;

            const roomMeta = gameStateManager.getRoomMetadata(lobbyCode);
            const players = gameStateManager.getPlayers(lobbyCode);
            const codeStack = gameStateManager.getCodeStack(lobbyCode);

            socket.emit('game:state', {
                room: roomMeta,
                players,
                codeStack
            });

        } catch (error) {
            console.error('Error getting game state:', error);
            socket.emit('game:error', { error: 'Failed to get game state' });
        }
    });

    /**
     * Handle disconnect
     */
    socket.on('disconnect', async () => {
        // Mark player as disconnected in all rooms
        const rooms = Array.from(socket.rooms);
        
        for (const lobbyCode of rooms) {
            if (lobbyCode === socket.id) continue; // Skip socket's own room

            // Broadcast disconnect event
            socket.to(lobbyCode).emit('game:player-disconnected', {
                socketID: socket.id
            });
        }
    });
};