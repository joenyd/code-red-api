import * as Y from 'yjs';
import type { 
    RoomMetadata, 
    PlayerState, 
    CodeBug, 
    GameStats, 
    GameConfig,
    Position,
    GameStatus
} from '../types/game-state.types';

/**
 * GameStateManager - Manages Yjs documents per game room
 * Each room gets its own Y.Doc for state isolation and performance
 */
export class GameStateManager {
    private documents: Map<string, Y.Doc> = new Map();

    /**
     * Create a new game room with initialized Yjs document
     */
    createRoom(lobbyID: string, hostID: string, maxPlayers: number = 8): Y.Doc {
        // Don't recreate if already exists
        if (this.documents.has(lobbyID)) {
            throw new Error(`Room ${lobbyID} already exists`);
        }

        const doc = new Y.Doc();

        // Initialize room metadata
        const room = doc.getMap('room');
        room.set('lobbyID', lobbyID);
        room.set('hostID', hostID);
        room.set('currentPlayerCount', 0);
        room.set('maxPlayers', maxPlayers);
        room.set('status', 'waiting');
        room.set('createdAt', Date.now());

        // Initialize empty players map
        doc.getMap('players');

        // Initialize empty code stack
        doc.getArray('codeStack');

        // Initialize game stats
        const gameStats = doc.getMap('gameStats');
        gameStats.set('totalBugsFixed', 0);
        gameStats.set('totalBugsAdded', 0);
        gameStats.set('totalScore', 0);
        gameStats.set('currentWave', 1);
        gameStats.set('difficulty', 1);
        gameStats.set('timeElapsed', 0);

        // Initialize game config
        const config = doc.getMap('config');
        config.set('gameMode', 'cooperative');
        config.set('winCondition', { type: 'bugs_fixed', value: 10 });
        config.set('bugSpawnRate', 5000); // ms
        config.set('allowReconnect', true);

        this.documents.set(lobbyID, doc);
        return doc;
    }

    /**
     * Get existing room document
     */
    getRoom(lobbyID: string): Y.Doc | undefined {
        return this.documents.get(lobbyID);
    }

    /**
     * Check if room exists
     */
    hasRoom(lobbyID: string): boolean {
        return this.documents.has(lobbyID);
    }

    /**
     * Add player to room
     */
    addPlayer(lobbyID: string, playerState: PlayerState): boolean {
        const doc = this.documents.get(lobbyID);
        if (!doc) {
            return false;
        }

        const players = doc.getMap('players');
        const room = doc.getMap('room');
        
        // Check if room is full
        const maxPlayers = room.get('maxPlayers') as number;
        const currentCount = room.get('currentPlayerCount') as number;
        
        if (currentCount >= maxPlayers) {
            return false;
        }

        // Add player
        players.set(playerState.id, playerState);
        
        // Update player count
        room.set('currentPlayerCount', currentCount + 1);

        return true;
    }

    /**
     * Remove player from room
     */
    removePlayer(lobbyID: string, playerID: string): boolean {
        const doc = this.documents.get(lobbyID);
        if (!doc) {
            return false;
        }

        const players = doc.getMap('players');
        const room = doc.getMap('room');

        if (!players.has(playerID)) {
            return false;
        }

        players.delete(playerID);
        
        // Update player count
        const currentCount = room.get('currentPlayerCount') as number;
        room.set('currentPlayerCount', Math.max(0, currentCount - 1));

        return true;
    }

    /**
     * Update player position
     */
    updatePlayerPosition(lobbyID: string, playerID: string, position: Position): boolean {
        const doc = this.documents.get(lobbyID);
        if (!doc) {
            return false;
        }

        const players = doc.getMap('players');
        const player = players.get(playerID) as PlayerState | undefined;
        
        if (!player) {
            return false;
        }

        // Create new player object with updated position (Yjs objects are immutable)
        const updatedPlayer: PlayerState = {
            ...player,
            position,
            lastActiveAt: Date.now()
        };
        players.set(playerID, updatedPlayer);

        return true;
    }

    /**
     * Push bug to code stack
     */
    pushBug(lobbyID: string, bug: CodeBug): boolean {
        const doc = this.documents.get(lobbyID);
        if (!doc) {
            return false;
        }

        const codeStack = doc.getArray('codeStack');
        codeStack.push([bug]);

        // Update stats if bug was added by player
        if (bug.brokenBy) {
            const gameStats = doc.getMap('gameStats');
            const totalBugsAdded = gameStats.get('totalBugsAdded') as number;
            gameStats.set('totalBugsAdded', totalBugsAdded + 1);
        }

        return true;
    }

    /**
     * Fix bug and remove from stack
     */
    fixBug(lobbyID: string, bugIndex: number, playerID: string): boolean {
        const doc = this.documents.get(lobbyID);
        if (!doc) {
            return false;
        }

        const codeStack = doc.getArray('codeStack');
        
        if (bugIndex < 0 || bugIndex >= codeStack.length) {
            return false;
        }

        // Remove from stack (no need to modify the bug)
        codeStack.delete(bugIndex, 1);

        // Update stats
        const gameStats = doc.getMap('gameStats');
        const totalBugsFixed = gameStats.get('totalBugsFixed') as number;
        gameStats.set('totalBugsFixed', totalBugsFixed + 1);

        // Update player stats (create new object)
        const players = doc.getMap('players');
        const player = players.get(playerID) as PlayerState | undefined;
        if (player) {
            const updatedPlayer: PlayerState = {
                ...player,
                stats: {
                    ...player.stats,
                    bugsFixed: player.stats.bugsFixed + 1,
                    score: player.stats.score + 10
                }
            };
            players.set(playerID, updatedPlayer);
        }

        return true;
    }

    /**
     * Update room status
     */
    updateRoomStatus(lobbyID: string, status: GameStatus): boolean {
        const doc = this.documents.get(lobbyID);
        if (!doc) {
            return false;
        }

        const room = doc.getMap('room');
        room.set('status', status);

        if (status === 'active' && !room.get('startedAt')) {
            room.set('startedAt', Date.now());
        } else if (status === 'completed' && !room.get('completedAt')) {
            room.set('completedAt', Date.now());
        }

        return true;
    }

    /**
     * Get room metadata
     */
    getRoomMetadata(lobbyID: string): RoomMetadata | null {
        const doc = this.documents.get(lobbyID);
        if (!doc) {
            return null;
        }

        const room = doc.getMap('room');
        return room.toJSON() as RoomMetadata;
    }

    /**
     * Get all players in room
     */
    getPlayers(lobbyID: string): PlayerState[] {
        const doc = this.documents.get(lobbyID);
        if (!doc) {
            return [];
        }

        const players = doc.getMap('players');
        return Array.from(players.values()) as PlayerState[];
    }

    /**
     * Get code stack
     */
    getCodeStack(lobbyID: string): CodeBug[] {
        const doc = this.documents.get(lobbyID);
        if (!doc) {
            return [];
        }

        const codeStack = doc.getArray('codeStack');
        return codeStack.toArray() as CodeBug[];
    }

    /**
     * Destroy room and cleanup
     */
    destroyRoom(lobbyID: string): void {
        const doc = this.documents.get(lobbyID);
        if (doc) {
            doc.destroy();
            this.documents.delete(lobbyID);
        }
    }

    /**
     * Get all active room IDs
     */
    getActiveRooms(): RoomMetadata[] {
        const lobbyIds = Array.from(this.documents.keys());
        return lobbyIds.map(lobbyID => this.getRoomMetadata(lobbyID) as RoomMetadata).filter(room => room !== null) as RoomMetadata[];
    }

    /**
     * Cleanup inactive rooms (no players for specified duration)
     */
    cleanupInactiveRooms(inactiveThresholdMs: number = 5 * 60 * 1000): number {
        let cleaned = 0;
        const now = Date.now();

        for (const [lobbyID, doc] of this.documents) {
            const room = doc.getMap('room');
            const players = doc.getMap('players');
            
            // If no players
            if (players.size === 0) {
                const createdAt = room.get('createdAt') as number;
                const lastActiveAt = room.get('lastActiveAt') as number | undefined;
                const checkTime = lastActiveAt || createdAt;

                if (now - checkTime > inactiveThresholdMs) {
                    this.destroyRoom(lobbyID);
                    cleaned++;
                }
            }
        }

        return cleaned;
    }
}

// Singleton instance
export const gameStateManager = new GameStateManager();