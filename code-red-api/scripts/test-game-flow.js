const { io } = require('socket.io-client');

const SERVER_URL = 'http://localhost:3000';
const LOBBY_CODE = '123456';

let hostSocket, player2Socket, player3Socket;
let playersJoined = 0;
let gameStarted = false;
let movements = { host: false, player2: false, player3: false };

console.log('🎮 Starting Game Flow Test...\n');

// Step 1: Create room by connecting host
console.log('Step 1: Creating room with host...');
hostSocket = io(SERVER_URL);

hostSocket.on('connect', () => {
    console.log('✓ Host connected to server');
    
    hostSocket.emit('game:join', {
        lobbyCode: LOBBY_CODE,
        playerID: 'host-1',
        name: 'Host Player',
        color: '#FF0000'
    });
});

hostSocket.on('game:joined', (data) => {
    playersJoined++;
    console.log(`✓ Host joined room: ${data.lobbyCode}`);
    console.log(`  - Player count: ${data.roomMeta.currentPlayerCount}`);
    console.log(`  - Host color: ${data.players[0].color}`);
    
    if (playersJoined === 1) {
        // Step 2: Join player 2
        console.log('\nStep 2: Joining Player 2...');
        player2Socket = io(SERVER_URL);
        
        player2Socket.on('connect', () => {
            console.log('✓ Player 2 connected');
            player2Socket.emit('game:join', {
                lobbyCode: LOBBY_CODE,
                playerID: 'player-2',
                name: 'Player Two',
                color: '#00FF00'
            });
        });
        
        player2Socket.on('game:joined', (data) => {
            console.log(`✓ Player 2 joined successfully`);
            console.log(`  - Player 2 color: ${data.players.find(p => p.id === 'player-2')?.color}`);
        });
    }
});

// Step 3: Listen for player join broadcasts
hostSocket.on('game:player-joined', (data) => {
    if (data.player.id === 'player-2' && playersJoined === 1) {
        playersJoined++;
        console.log(`✓ Player 2 joined the room`);
        console.log(`  - Total players: ${data.playerCount}`);
        console.log(`  - Player 2 color: ${data.player.color}`);
        
        // Step 3: Join player 3
        console.log('\nStep 3: Joining Player 3...');
        player3Socket = io(SERVER_URL);
        
        player3Socket.on('connect', () => {
            console.log('✓ Player 3 connected');
            player3Socket.emit('game:join', {
                lobbyCode: LOBBY_CODE,
                playerID: 'player-3',
                name: 'Player Three',
                color: '#0000FF'
            });
        });
        
        player3Socket.on('game:joined', (data) => {
            console.log(`✓ Player 3 joined successfully`);
            console.log(`  - Player 3 color: ${data.players.find(p => p.id === 'player-3')?.color}`);
        });
    } else if (data.player.id === 'player-3' && playersJoined === 2) {
        playersJoined++;
        console.log(`✓ Player 3 joined the room`);
        console.log(`  - Total players: ${data.playerCount}`);
        console.log(`  - Player 3 color: ${data.player.color}`);
        
        // Step 4: Verify all 3 players and get room state
        setTimeout(() => {
            console.log('\nStep 4: Verifying room state...');
            hostSocket.emit('game:get-state', { lobbyCode: LOBBY_CODE });
        }, 500);
    }
});

// Get room state
hostSocket.on('game:state', (data) => {
    if (!gameStarted) {
        console.log('✓ Room state retrieved:');
        console.log(`  - Total players: ${data.players.length}`);
        data.players.forEach(p => {
            console.log(`    • ${p.name} (${p.id}): ${p.color}`);
        });
        console.log(`  - Room status: ${data.room.status}`);
        
        // Step 5: Start the game
        console.log('\nStep 5: Starting game...');
        hostSocket.emit('game:start', {
            lobbyCode: LOBBY_CODE,
            playerID: 'host-1'
        });
    }
});

// Listen for game start
hostSocket.on('game:started', (data) => {
    gameStarted = true;
    console.log(`✓ Game started at: ${new Date(data.startedAt).toLocaleTimeString()}`);
    
    // Step 6: Move all players
    console.log('\nStep 6: Moving players...');
    
    // Host moves
    console.log('  - Moving host to (100, 100)...');
    hostSocket.emit('game:move', {
        lobbyCode: LOBBY_CODE,
        playerID: 'host-1',
        position: { x: 100, y: 100 }
    });
    
    setTimeout(() => {
        console.log('  - Moving player 2 to (200, 150)...');
        player2Socket.emit('game:move', {
            lobbyCode: LOBBY_CODE,
            playerID: 'player-2',
            position: { x: 200, y: 150 }
        });
    }, 200);
    
    setTimeout(() => {
        console.log('  - Moving player 3 to (300, 200)...');
        player3Socket.emit('game:move', {
            lobbyCode: LOBBY_CODE,
            playerID: 'player-3',
            position: { x: 300, y: 200 }
        });
    }, 400);
    
    // Verify movements
    setTimeout(() => {
        console.log('\nStep 7: Verifying movements...');
        hostSocket.emit('game:get-state', { lobbyCode: LOBBY_CODE });
    }, 800);
});

// Verify final positions
let movementCheckCount = 0;
hostSocket.on('game:state', (data) => {
    if (gameStarted && movementCheckCount === 0) {
        movementCheckCount++;
        console.log('✓ Final player positions:');
        data.players.forEach(p => {
            console.log(`  - ${p.name}: (${p.position.x}, ${p.position.y})`);
            
            if (p.id === 'host-1' && p.position.x === 100 && p.position.y === 100) {
                movements.host = true;
            }
            if (p.id === 'player-2' && p.position.x === 200 && p.position.y === 150) {
                movements.player2 = true;
            }
            if (p.id === 'player-3' && p.position.x === 300 && p.position.y === 200) {
                movements.player3 = true;
            }
        });
        
        // Print summary
        console.log('\n' + '='.repeat(50));
        console.log('TEST SUMMARY');
        console.log('='.repeat(50));
        console.log(`Room Created: ${LOBBY_CODE}`);
        console.log(`Players Joined: ${playersJoined}/3`);
        console.log(`All Players Have Colors: ${data.players.every(p => p.color)}`);
        console.log(`Game Started: ${gameStarted}`);
        console.log(`Host Movement Confirmed: ${movements.host}`);
        console.log(`Player 2 Movement Confirmed: ${movements.player2}`);
        console.log(`Player 3 Movement Confirmed: ${movements.player3}`);
        console.log('='.repeat(50));
        
        const allSuccess = playersJoined === 3 && 
                          gameStarted && 
                          movements.host && 
                          movements.player2 && 
                          movements.player3;
        
        if (allSuccess) {
            console.log('\n🎉 ALL TESTS PASSED! 🎉\n');
        } else {
            console.log('\n❌ SOME TESTS FAILED ❌\n');
        }
        
        // Cleanup and exit
        setTimeout(() => {
            hostSocket.disconnect();
            player2Socket.disconnect();
            player3Socket.disconnect();
            console.log('Disconnected all clients. Exiting...');
            process.exit(allSuccess ? 0 : 1);
        }, 1000);
    }
});

// Error handling
[hostSocket, player2Socket, player3Socket].forEach(socket => {
    if (socket) {
        socket.on('game:error', (error) => {
            console.error('❌ Game error:', error);
        });
        
        socket.on('connect_error', (error) => {
            console.error('❌ Connection error:', error.message);
            console.log('\n⚠️  Make sure the server is running on http://localhost:3000');
            process.exit(1);
        });
    }
});

// Timeout failsafe
setTimeout(() => {
    console.log('\n⏱️  Test timeout - taking too long');
    process.exit(1);
}, 30000);