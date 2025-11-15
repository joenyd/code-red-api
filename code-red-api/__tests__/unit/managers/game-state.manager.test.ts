import { GameStateManager } from '../../../src/managers/game-state.manager';
import type { PlayerState, CodeBug } from '../../../src/types/game-state.types';

describe('GameStateManager', () => {
    let manager: GameStateManager;

    beforeEach(() => {
        manager = new GameStateManager();
    });

    afterEach(() => {
        // Cleanup all rooms
        const rooms = manager.getActiveRooms();
        rooms.forEach(lobbyID => manager.destroyRoom(lobbyID));
    });

    describe('createRoom', () => {
        it('should create a new room with initial state', () => {
            const lobbyID = 'test-lobby-1';
            const hostID = 'host-1';
            const maxPlayers = 8;

            const doc = manager.createRoom(lobbyID, hostID, maxPlayers);

            expect(doc).toBeDefined();
            expect(manager.hasRoom(lobbyID)).toBe(true);

            const roomMeta = manager.getRoomMetadata(lobbyID);
            expect(roomMeta).not.toBeNull();
            expect(roomMeta?.lobbyID).toBe(lobbyID);
            expect(roomMeta?.hostID).toBe(hostID);
            expect(roomMeta?.maxPlayers).toBe(maxPlayers);
            expect(roomMeta?.currentPlayerCount).toBe(0);
            expect(roomMeta?.status).toBe('waiting');
        });

        it('should throw error if room already exists', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            expect(() => manager.createRoom(lobbyID, 'host-2')).toThrow('Room test-lobby-1 already exists');
        });

        it('should initialize empty players map', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const players = manager.getPlayers(lobbyID);
            expect(players).toEqual([]);
        });

        it('should initialize empty code stack', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const codeStack = manager.getCodeStack(lobbyID);
            expect(codeStack).toEqual([]);
        });

        it('should initialize game stats', () => {
            const lobbyID = 'test-lobby-1';
            const doc = manager.createRoom(lobbyID, 'host-1');

            const gameStats = doc.getMap('gameStats');
            expect(gameStats.get('totalBugsFixed')).toBe(0);
            expect(gameStats.get('totalBugsAdded')).toBe(0);
            expect(gameStats.get('totalScore')).toBe(0);
            expect(gameStats.get('currentWave')).toBe(1);
        });
    });

    describe('getRoom', () => {
        it('should return undefined for non-existent room', () => {
            const doc = manager.getRoom('non-existent');
            expect(doc).toBeUndefined();
        });

        it('should return document for existing room', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const doc = manager.getRoom(lobbyID);
            expect(doc).toBeDefined();
        });
    });

    describe('addPlayer', () => {
        it('should add player to room', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1', 4);

            const player: PlayerState = {
                id: 'player-1',
                name: 'Test Player',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            const added = manager.addPlayer(lobbyID, player);
            expect(added).toBe(true);

            const players = manager.getPlayers(lobbyID);
            expect(players).toHaveLength(1);
            expect(players[0].id).toBe('player-1');
        });

        it('should increment player count', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1', 4);

            const player: PlayerState = {
                id: 'player-1',
                name: 'Test Player',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            manager.addPlayer(lobbyID, player);

            const roomMeta = manager.getRoomMetadata(lobbyID);
            expect(roomMeta?.currentPlayerCount).toBe(1);
        });

        it('should reject player when room is full', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1', 2);

            const player1: PlayerState = {
                id: 'player-1',
                name: 'Player 1',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            const player2: PlayerState = {
                id: 'player-2',
                name: 'Player 2',
                color: '#00FF00',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            const player3: PlayerState = {
                id: 'player-3',
                name: 'Player 3',
                color: '#0000FF',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            expect(manager.addPlayer(lobbyID, player1)).toBe(true);
            expect(manager.addPlayer(lobbyID, player2)).toBe(true);
            expect(manager.addPlayer(lobbyID, player3)).toBe(false);
        });

        it('should return false for non-existent room', () => {
            const player: PlayerState = {
                id: 'player-1',
                name: 'Test Player',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            const added = manager.addPlayer('non-existent', player);
            expect(added).toBe(false);
        });
    });

    describe('removePlayer', () => {
        it('should remove player from room', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const player: PlayerState = {
                id: 'player-1',
                name: 'Test Player',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            manager.addPlayer(lobbyID, player);
            const removed = manager.removePlayer(lobbyID, 'player-1');

            expect(removed).toBe(true);
            expect(manager.getPlayers(lobbyID)).toHaveLength(0);
        });

        it('should decrement player count', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const player: PlayerState = {
                id: 'player-1',
                name: 'Test Player',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            manager.addPlayer(lobbyID, player);
            manager.removePlayer(lobbyID, 'player-1');

            const roomMeta = manager.getRoomMetadata(lobbyID);
            expect(roomMeta?.currentPlayerCount).toBe(0);
        });

        it('should return false for non-existent player', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const removed = manager.removePlayer(lobbyID, 'non-existent');
            expect(removed).toBe(false);
        });
    });

    describe('updatePlayerPosition', () => {
        it('should update player position', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const player: PlayerState = {
                id: 'player-1',
                name: 'Test Player',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            manager.addPlayer(lobbyID, player);

            const newPosition = { x: 100, y: 200 };
            const updated = manager.updatePlayerPosition(lobbyID, 'player-1', newPosition);

            expect(updated).toBe(true);

            const players = manager.getPlayers(lobbyID);
            expect(players[0].position).toEqual(newPosition);
        });

        it('should return false for non-existent player', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const updated = manager.updatePlayerPosition(lobbyID, 'non-existent', { x: 100, y: 200 });
            expect(updated).toBe(false);
        });
    });

    describe('pushBug', () => {
        it('should add bug to code stack', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const bug: CodeBug = {
                id: 'bug-1',
                code: 'console.log("bug")',
                isBroken: true,
                bugType: 'syntax',
                severity: 'high',
                createdAt: Date.now()
            };

            const pushed = manager.pushBug(lobbyID, bug);
            expect(pushed).toBe(true);

            const codeStack = manager.getCodeStack(lobbyID);
            expect(codeStack).toHaveLength(1);
            expect(codeStack[0].id).toBe('bug-1');
        });

        it('should increment bugs added stat when bug has brokenBy', () => {
            const lobbyID = 'test-lobby-1';
            const doc = manager.createRoom(lobbyID, 'host-1');

            const bug: CodeBug = {
                id: 'bug-1',
                code: 'console.log("bug")',
                isBroken: true,
                bugType: 'syntax',
                severity: 'high',
                brokenBy: 'player-1',
                createdAt: Date.now()
            };

            manager.pushBug(lobbyID, bug);

            const gameStats = doc.getMap('gameStats');
            expect(gameStats.get('totalBugsAdded')).toBe(1);
        });
    });

    describe('fixBug', () => {
        it('should remove bug from stack and update stats', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const player: PlayerState = {
                id: 'player-1',
                name: 'Test Player',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            manager.addPlayer(lobbyID, player);

            const bug: CodeBug = {
                id: 'bug-1',
                code: 'console.log("bug")',
                isBroken: true,
                bugType: 'syntax',
                severity: 'high',
                createdAt: Date.now()
            };

            manager.pushBug(lobbyID, bug);

            const fixed = manager.fixBug(lobbyID, 0, 'player-1');
            expect(fixed).toBe(true);

            const codeStack = manager.getCodeStack(lobbyID);
            expect(codeStack).toHaveLength(0);
        });

        it('should update player stats when bug is fixed', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const player: PlayerState = {
                id: 'player-1',
                name: 'Test Player',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            manager.addPlayer(lobbyID, player);

            const bug: CodeBug = {
                id: 'bug-1',
                code: 'console.log("bug")',
                isBroken: true,
                bugType: 'syntax',
                severity: 'high',
                createdAt: Date.now()
            };

            manager.pushBug(lobbyID, bug);
            manager.fixBug(lobbyID, 0, 'player-1');

            const players = manager.getPlayers(lobbyID);
            expect(players[0].stats.bugsFixed).toBe(1);
            expect(players[0].stats.score).toBe(10);
        });

        it('should return false for invalid bug index', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const fixed = manager.fixBug(lobbyID, 5, 'player-1');
            expect(fixed).toBe(false);
        });
    });

    describe('updateRoomStatus', () => {
        it('should update room status', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const updated = manager.updateRoomStatus(lobbyID, 'active');
            expect(updated).toBe(true);

            const roomMeta = manager.getRoomMetadata(lobbyID);
            expect(roomMeta?.status).toBe('active');
        });

        it('should set startedAt when status becomes active', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            manager.updateRoomStatus(lobbyID, 'active');

            const roomMeta = manager.getRoomMetadata(lobbyID);
            expect(roomMeta?.startedAt).toBeDefined();
        });

        it('should set completedAt when status becomes completed', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            manager.updateRoomStatus(lobbyID, 'completed');

            const roomMeta = manager.getRoomMetadata(lobbyID);
            expect(roomMeta?.completedAt).toBeDefined();
        });
    });

    describe('destroyRoom', () => {
        it('should remove room from manager', () => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            manager.destroyRoom(lobbyID);

            expect(manager.hasRoom(lobbyID)).toBe(false);
            expect(manager.getRoom(lobbyID)).toBeUndefined();
        });
    });

    describe('cleanupInactiveRooms', () => {
        it('should remove empty rooms older than threshold', (done) => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            // Wait a bit
            setTimeout(() => {
                const cleaned = manager.cleanupInactiveRooms(100); // 100ms threshold
                expect(cleaned).toBe(1);
                expect(manager.hasRoom(lobbyID)).toBe(false);
                done();
            }, 150);
        });

        it('should not remove rooms with players', (done) => {
            const lobbyID = 'test-lobby-1';
            manager.createRoom(lobbyID, 'host-1');

            const player: PlayerState = {
                id: 'player-1',
                name: 'Test Player',
                color: '#FF0000',
                position: { x: 0, y: 0 },
                isConnected: true,
                joinedAt: Date.now(),
                lastActiveAt: Date.now(),
                stats: { bugsFixed: 0, bugsAdded: 0, score: 0 }
            };

            manager.addPlayer(lobbyID, player);

            setTimeout(() => {
                const cleaned = manager.cleanupInactiveRooms(100);
                expect(cleaned).toBe(0);
                expect(manager.hasRoom(lobbyID)).toBe(true);
                done();
            }, 150);
        });
    });
});