# Code Red API - Multiplayer Game Backend

A scalable real-time multiplayer game backend using Yjs CRDTs for conflict-free collaborative state management.

## Features

- ✅ **Yjs CRDT Integration** - Automatic conflict resolution for concurrent player actions
- ✅ **Redis Persistence** - Document snapshots and pub/sub for multi-server scaling
- ✅ **Socket.io** - Real-time bidirectional communication
- ✅ **Document-per-Room** - Isolated game state for each lobby
- ✅ **Auto-Save & Recovery** - Periodic Redis backups with graceful recovery
- ✅ **Horizontal Scaling** - Redis adapter enables multi-server deployment
- ✅ **TDD Approach** - Comprehensive unit tests (41 tests passing)

## Game State Structure

Each room manages:
- **Players** with positions, stats, and connection status
- **Code Stack** with bugs to fix/break
- **Game Stats** tracking progress
- **Room Metadata** for player count, status, etc.

## Quick Start

### Prerequisites
- Node.js 23+
- Redis server

### Installation

```bash
npm install
```

### Development

```bash
# Start Redis (if not running)
redis-server

# Run tests
npm test

# Run in development mode
npm run dev
```

### Docker

```bash
# Build image
docker build -t code-red-api:latest .

# Run container
docker run -p 3000:3000 \
  -e REDIS_HOST=redis \
  -e REDIS_PORT=6379 \
  code-red-api:latest
```

## Environment Variables

```bash
PORT=3000                    # Server port
REDIS_HOST=localhost         # Redis host
REDIS_PORT=6379             # Redis port
REDIS_PASSWORD=             # Redis password (optional)
NODE_ENV=production         # Environment
```

## API Usage

### Socket.io Events

#### Join Game
```javascript
socket.emit('game:join', {
  lobbyID: 'lobby-123',
  playerID: 'player-1',
  name: 'Player Name',
  color: '#FF0000'
});
```

#### Move Player
```javascript
socket.emit('game:move', {
  lobbyID: 'lobby-123',
  playerID: 'player-1',
  position: { x: 100, y: 200 }
});
```

#### Push Bug to Stack
```javascript
socket.emit('game:push-bug', {
  lobbyID: 'lobby-123',
  bug: {
    code: 'console.log("bug")',
    isBroken: true,
    bugType: 'syntax',
    severity: 'high'
  }
});
```

#### Fix Bug
```javascript
socket.emit('game:fix-bug', {
  lobbyID: 'lobby-123',
  playerID: 'player-1',
  bugIndex: 0
});
```

#### Yjs Sync (automatic)
```javascript
// Send update
socket.emit('yjs-update', {
  lobbyID: 'lobby-123',
  update: base64EncodedUpdate
});

// Receive updates
socket.on('yjs-update', (data) => {
  // Apply update to local Yjs document
  Y.applyUpdate(doc, Buffer.from(data.update, 'base64'));
});
```

## Architecture

### Document-Per-Room Model
Each game room has its own isolated Yjs document:
- Prevents cross-room interference
- Enables targeted cleanup
- Reduces memory footprint

### Auto-Save Strategy
- In-memory for fast access
- Redis backup every 30 seconds
- Recovery on server restart

### Scalability
- Redis adapter synchronizes across servers
- Horizontal scaling ready
- Room sharding for load distribution

## Testing

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# Coverage
npm run test:coverage
```

**Test Coverage:**
- ✅ GameStateManager (27 tests)
- ✅ Redis Persistence (14 tests)
- Total: 41 tests passing

## Project Structure

```
src/
├── managers/
│   ├── game-state.manager.ts    # Yjs document management per room
│   ├── lobby.manager.ts          # Lobby operations
│   └── player.manager.ts         # Player operations
├── redis/
│   ├── client.ts                 # Redis connection
│   └── persistence.ts            # Save/load Yjs documents
├── yjs/
│   └── sync-provider.ts          # Socket.io Yjs sync
├── types/
│   └── game-state.types.ts       # TypeScript types
├── sockets/
│   ├── lobby.events.ts           # Lobby socket events
│   └── movements.events.ts       # Movement socket events
└── server.ts                     # Main entry point

__tests__/
├── unit/
│   ├── managers/                 # Manager tests
│   └── redis/                    # Redis tests
└── utils/
    └── test-helpers.ts           # Test utilities
```

## Redis Keys

```
game:{lobbyID}:state       → Yjs document (base64 encoded)
game:{lobbyID}:meta        → Room metadata (hash)
active_rooms:list          → Active rooms index (sorted set)
```

## Contributing

1. Write tests FIRST (TDD: Red → Green → Refactor)
2. Run `npm test` before committing
3. Follow .clinerules guidelines
4. Keep test coverage above 80%

## License

ISC