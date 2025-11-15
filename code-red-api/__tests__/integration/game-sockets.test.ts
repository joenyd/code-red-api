import { Server } from 'socket.io';
import { io as Client, Socket as ClientSocket } from 'socket.io-client';
import { createServer } from 'http';
import { gameStateManager } from '../../src/managers/game-state.manager';
import { registerGameEvents } from '../../src/sockets/game.events';

describe('Game Socket Integration', () => {
    let io: Server;
    let serverSocket: any;
    let clientSocket: ClientSocket;
    let httpServer: any;
    const TEST_PORT = 3001;

    beforeAll((done) => {
        httpServer = createServer();
        io = new Server(httpServer, {
            cors: { origin: '*' }
        });

        httpServer.listen(TEST_PORT, () => {
            done();
        });

        io.on('connection', (socket) => {
            serverSocket = socket;
            registerGameEvents(io, socket);
        });
    });

    afterAll((done) => {
        io.close();
        httpServer.close(done);
    });

    beforeEach((done) => {
        // Clean up ALL rooms before each test
        const rooms = gameStateManager.getActiveRooms();
        rooms.forEach(room => {
            gameStateManager.destroyRoom(room);
        });
        
        clientSocket = Client(`http://localhost:${TEST_PORT}`);
        clientSocket.on('connect', done);
    });

    afterEach((done) => {
        if (clientSocket.connected) {
            clientSocket.disconnect();
        }
        // Clean up all rooms after test
        const rooms = gameStateManager.getActiveRooms();
        rooms.forEach(room => {
            gameStateManager.destroyRoom(room);
        });
        // Wait for cleanup
        setTimeout(done, 200);
    });

    describe('game:join', () => {
        it('should allow player to join game with valid data', (done) => {
            const joinData = {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Test Player',
                color: '#FF0000'
            };

            clientSocket.on('game:joined', (data) => {
                expect(data.lobbyCode).toBe('123456');
                expect(data.playerID).toBe('player-1');
                expect(data.roomMeta).toBeDefined();
                expect(data.players).toHaveLength(1);
                done();
            });

            clientSocket.emit('game:join', joinData);
        });

        it('should reject join with invalid lobby code format', (done) => {
            const joinData = {
                lobbyCode: 'invalid',
                playerID: 'player-1',
                name: 'Test Player',
                color: '#FF0000'
            };

            clientSocket.on('game:error', (data) => {
                expect(data.errors).toBeDefined();
                expect(data.errors.length).toBeGreaterThan(0);
                done();
            });

            clientSocket.emit('game:join', joinData);
        });

        it('should reject join with invalid color format', (done) => {
            const joinData = {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Test Player',
                color: 'red' // Invalid hex color
            };

            clientSocket.on('game:error', (data) => {
                expect(data.errors).toBeDefined();
                done();
            });

            clientSocket.emit('game:join', joinData);
        });

        it('should reject join with missing player name', (done) => {
            const joinData = {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: '',
                color: '#FF0000'
            };

            clientSocket.on('game:error', (data) => {
                expect(data.errors).toBeDefined();
                done();
            });

            clientSocket.emit('game:join', joinData);
        });
    });

    describe('game:leave', () => {
        it('should allow player to leave game', (done) => {
            const joinData = {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Test Player',
                color: '#FF0000'
            };

            clientSocket.on('game:joined', () => {
                clientSocket.emit('game:leave', {
                    lobbyCode: '123456',
                    playerID: 'player-1'
                });
            });

            clientSocket.on('game:left', (data) => {
                expect(data.lobbyCode).toBe('123456');
                done();
            });

            clientSocket.emit('game:join', joinData);
        });
    });

    describe('Multiple players', () => {
        it('should allow multiple players to join same room', (done) => {
            const client2 = Client(`http://localhost:${TEST_PORT}`);
            
            let player1Joined = false;
            let player2Joined = false;

            const checkBothJoined = () => {
                if (player1Joined && player2Joined) {
                    const players = gameStateManager.getPlayers('123456');
                    expect(players.length).toBe(2);
                    client2.disconnect();
                    done();
                }
            };

            clientSocket.on('game:joined', () => {
                player1Joined = true;
                checkBothJoined();
            });

            client2.on('connect', () => {
                client2.on('game:joined', () => {
                    player2Joined = true;
                    checkBothJoined();
                });

                client2.emit('game:join', {
                    lobbyCode: '123456',
                    playerID: 'player-2',
                    name: 'Player 2',
                    color: '#00FF00'
                });
            });

            clientSocket.emit('game:join', {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Player 1',
                color: '#FF0000'
            });
        });

        it('should broadcast when player joins', (done) => {
            const client2 = Client(`http://localhost:${TEST_PORT}`);

            clientSocket.on('game:joined', () => {
                // First player joined, now add second player
                client2.on('connect', () => {
                    client2.emit('game:join', {
                        lobbyCode: '123456',
                        playerID: 'player-2',
                        name: 'Player 2',
                        color: '#00FF00'
                    });
                });
            });

            // First player should receive broadcast of second player joining
            clientSocket.on('game:player-joined', (data) => {
                expect(data.player.id).toBe('player-2');
                expect(data.playerCount).toBe(2);
                client2.disconnect();
                done();
            });

            clientSocket.emit('game:join', {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Player 1',
                color: '#FF0000'
            });
        });
    });

    describe('game:start', () => {
        it('should allow host to start game', (done) => {
            clientSocket.on('game:joined', () => {
                clientSocket.emit('game:start', {
                    lobbyCode: '123456',
                    playerID: 'player-1'
                });
            });

            clientSocket.on('game:started', (data) => {
                expect(data.startedAt).toBeDefined();
                done();
            });

            clientSocket.emit('game:join', {
                lobbyCode: '123456',
                playerID: 'player-1', // This will be the host
                name: 'Host',
                color: '#FF0000'
            });
        });

        it('should reject non-host trying to start game', (done) => {
            const client2 = Client(`http://localhost:${TEST_PORT}`);

            clientSocket.on('game:joined', () => {
                client2.on('connect', () => {
                    client2.on('game:joined', () => {
                        // Try to start as non-host
                        client2.emit('game:start', {
                            lobbyCode: '123456',
                            playerID: 'player-2'
                        });
                    });

                    client2.on('game:error', (data) => {
                        expect(data.error).toContain('host');
                        client2.disconnect();
                        done();
                    });

                    client2.emit('game:join', {
                        lobbyCode: '123456',
                        playerID: 'player-2',
                        name: 'Player 2',
                        color: '#00FF00'
                    });
                });
            });

            clientSocket.emit('game:join', {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Host',
                color: '#FF0000'
            });
        });
    });

    describe('game:fix-bug', () => {
        it('should allow player to fix a bug', (done) => {
            clientSocket.on('game:joined', () => {
                // Manually add a bug to the game state
                const bug = {
                    id: 'bug-1',
                    code: 'console.log("test")',
                    isBroken: true,
                    bugType: 'syntax' as const,
                    severity: 'medium' as const,
                    createdAt: Date.now()
                };
                gameStateManager.pushBug('123456', bug);

                // Try to fix it
                clientSocket.emit('game:fix-bug', {
                    lobbyCode: '123456',
                    playerID: 'player-1',
                    bugIndex: 0
                });
            });

            clientSocket.on('game:bug-fixed', (data) => {
                expect(data.bugIndex).toBe(0);
                expect(data.playerID).toBe('player-1');
                expect(data.playerStats).toBeDefined();
                done();
            });

            clientSocket.emit('game:join', {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Player 1',
                color: '#FF0000'
            });
        });

        it('should reject invalid bug index', (done) => {
            clientSocket.on('game:joined', () => {
                clientSocket.emit('game:fix-bug', {
                    lobbyCode: '123456',
                    playerID: 'player-1',
                    bugIndex: 999 // Invalid index
                });
            });

            clientSocket.on('game:error', (data) => {
                expect(data.error).toContain('Invalid bug index');
                done();
            });

            clientSocket.emit('game:join', {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Player 1',
                color: '#FF0000'
            });
        });
    });

    describe('game:get-state', () => {
        it('should return current game state', (done) => {
            clientSocket.on('game:joined', () => {
                clientSocket.emit('game:get-state', {
                    lobbyCode: '123456'
                });
            });

            clientSocket.on('game:state', (data) => {
                expect(data.room).toBeDefined();
                expect(data.players).toBeDefined();
                expect(data.codeStack).toBeDefined();
                done();
            });

            clientSocket.emit('game:join', {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Player 1',
                color: '#FF0000'
            });
        });
    });

    describe('Disconnect handling', () => {
        it('should broadcast when player disconnects', (done) => {
            const client2 = Client(`http://localhost:${TEST_PORT}`);

            // Set up disconnect listener first
            clientSocket.on('game:player-disconnected', (data) => {
                expect(data.socketID).toBeDefined();
                done();
            });

            clientSocket.on('game:joined', () => {
                // First player joined
                client2.on('connect', () => {
                    client2.emit('game:join', {
                        lobbyCode: '123456',
                        playerID: 'player-2',
                        name: 'Player 2',
                        color: '#00FF00'
                    });

                    client2.on('game:joined', () => {
                        // Both players joined, now disconnect second player
                        setTimeout(() => {
                            client2.disconnect();
                        }, 100);
                    });
                });
            });

            clientSocket.emit('game:join', {
                lobbyCode: '123456',
                playerID: 'player-1',
                name: 'Player 1',
                color: '#FF0000'
            });
        });
    });
});