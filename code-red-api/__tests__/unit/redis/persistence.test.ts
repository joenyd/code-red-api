import * as Y from 'yjs';
import { 
    saveDocumentToRedis, 
    loadDocumentFromRedis,
    deleteDocumentFromRedis,
    getActiveRoomsFromRedis,
    saveRoomMetadataToRedis,
    getRoomMetadataFromRedis
} from '../../../src/redis/persistence';
import { getRedisClient } from '../../../src/redis/client';

// Mock Redis client
jest.mock('../../../src/redis/client');

describe('Redis Persistence', () => {
    let mockRedis: any;
    let consoleErrorSpy: jest.SpyInstance;

    beforeEach(() => {
        // Suppress console.error during tests
        consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        
        mockRedis = {
            setex: jest.fn().mockResolvedValue('OK'),
            zadd: jest.fn().mockResolvedValue(1),
            get: jest.fn(),
            del: jest.fn().mockResolvedValue(1),
            zrem: jest.fn().mockResolvedValue(1),
            zrange: jest.fn(),
            zremrangebyscore: jest.fn(),
            hmset: jest.fn().mockResolvedValue('OK'),
            expire: jest.fn().mockResolvedValue(1),
            hgetall: jest.fn()
        };

        (getRedisClient as jest.Mock).mockReturnValue(mockRedis);
    });

    afterEach(() => {
        // Restore console.error
        consoleErrorSpy.mockRestore();
    });

    describe('saveDocumentToRedis', () => {
        it('should save Yjs document to Redis', async () => {
            const doc = new Y.Doc();
            const map = doc.getMap('test');
            map.set('key', 'value');

            const result = await saveDocumentToRedis('lobby-1', doc, 3600);

            expect(result).toBe(true);
            expect(mockRedis.setex).toHaveBeenCalled();
            expect(mockRedis.zadd).toHaveBeenCalledWith('active_rooms:list', expect.any(Number), 'lobby-1');
        });

        it('should return false on error', async () => {
            mockRedis.setex.mockRejectedValue(new Error('Redis error'));

            const doc = new Y.Doc();
            const result = await saveDocumentToRedis('lobby-1', doc);

            expect(result).toBe(false);
        });
    });

    describe('loadDocumentFromRedis', () => {
        it('should load Yjs document from Redis', async () => {
            const originalDoc = new Y.Doc();
            const map = originalDoc.getMap('test');
            map.set('key', 'value');

            const state = Y.encodeStateAsUpdate(originalDoc);
            const base64State = Buffer.from(state).toString('base64');

            mockRedis.get.mockResolvedValue(base64State);

            const newDoc = new Y.Doc();
            const result = await loadDocumentFromRedis('lobby-1', newDoc);

            expect(result).toBe(true);
            expect(newDoc.getMap('test').get('key')).toBe('value');
        });

        it('should return false if document not found', async () => {
            mockRedis.get.mockResolvedValue(null);

            const doc = new Y.Doc();
            const result = await loadDocumentFromRedis('lobby-1', doc);

            expect(result).toBe(false);
        });

        it('should return false on error', async () => {
            mockRedis.get.mockRejectedValue(new Error('Redis error'));

            const doc = new Y.Doc();
            const result = await loadDocumentFromRedis('lobby-1', doc);

            expect(result).toBe(false);
        });
    });

    describe('deleteDocumentFromRedis', () => {
        it('should delete document and remove from index', async () => {
            const result = await deleteDocumentFromRedis('lobby-1');

            expect(result).toBe(true);
            expect(mockRedis.del).toHaveBeenCalledWith('game:lobby-1:state');
            expect(mockRedis.zrem).toHaveBeenCalledWith('active_rooms:list', 'lobby-1');
        });

        it('should return false on error', async () => {
            mockRedis.del.mockRejectedValue(new Error('Redis error'));

            const result = await deleteDocumentFromRedis('lobby-1');

            expect(result).toBe(false);
        });
    });

    describe('getActiveRoomsFromRedis', () => {
        it('should return list of active rooms', async () => {
            mockRedis.zrange.mockResolvedValue(['lobby-1', 'lobby-2', 'lobby-3']);

            const rooms = await getActiveRoomsFromRedis();

            expect(rooms).toEqual(['lobby-1', 'lobby-2', 'lobby-3']);
            expect(mockRedis.zrange).toHaveBeenCalledWith('active_rooms:list', 0, -1);
        });

        it('should return empty array on error', async () => {
            mockRedis.zrange.mockRejectedValue(new Error('Redis error'));

            const rooms = await getActiveRoomsFromRedis();

            expect(rooms).toEqual([]);
        });
    });

    describe('saveRoomMetadataToRedis', () => {
        it('should save room metadata', async () => {
            const metadata = {
                playerCount: 4,
                maxPlayers: 8,
                status: 'active',
                hostID: 'player-1',
                createdAt: Date.now()
            };

            const result = await saveRoomMetadataToRedis('lobby-1', metadata);

            expect(result).toBe(true);
            expect(mockRedis.hmset).toHaveBeenCalledWith('game:lobby-1:meta', metadata);
            expect(mockRedis.expire).toHaveBeenCalledWith('game:lobby-1:meta', 3600);
        });

        it('should return false on error', async () => {
            mockRedis.hmset.mockRejectedValue(new Error('Redis error'));

            const metadata = {
                playerCount: 4,
                maxPlayers: 8,
                status: 'active',
                hostID: 'player-1',
                createdAt: Date.now()
            };

            const result = await saveRoomMetadataToRedis('lobby-1', metadata);

            expect(result).toBe(false);
        });
    });

    describe('getRoomMetadataFromRedis', () => {
        it('should retrieve room metadata', async () => {
            const metadata = {
                playerCount: '4',
                maxPlayers: '8',
                status: 'active',
                hostID: 'player-1'
            };

            mockRedis.hgetall.mockResolvedValue(metadata);

            const result = await getRoomMetadataFromRedis('lobby-1');

            expect(result).toEqual(metadata);
            expect(mockRedis.hgetall).toHaveBeenCalledWith('game:lobby-1:meta');
        });

        it('should return null if metadata not found', async () => {
            mockRedis.hgetall.mockResolvedValue({});

            const result = await getRoomMetadataFromRedis('lobby-1');

            expect(result).toBeNull();
        });

        it('should return null on error', async () => {
            mockRedis.hgetall.mockRejectedValue(new Error('Redis error'));

            const result = await getRoomMetadataFromRedis('lobby-1');

            expect(result).toBeNull();
        });
    });
});