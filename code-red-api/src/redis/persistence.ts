import * as Y from 'yjs';
import { getRedisClient } from './client';

/**
 * Redis persistence for Yjs documents
 * Saves and loads document state from Redis
 */

const REDIS_KEY_PREFIX = 'game:';
const REDIS_STATE_SUFFIX = ':state';
const REDIS_ROOM_INDEX = 'active_rooms:list';

/**
 * Save Yjs document to Redis
 */
export const saveDocumentToRedis = async (
    lobbyID: string, 
    doc: Y.Doc, 
    ttlSeconds: number = 3600
): Promise<boolean> => {
    try {
        const redis = getRedisClient();
        const key = `${REDIS_KEY_PREFIX}${lobbyID}${REDIS_STATE_SUFFIX}`;
        
        // Encode Yjs document as binary update
        const state = Y.encodeStateAsUpdate(doc);
        const base64State = Buffer.from(state).toString('base64');
        
        // Save to Redis with TTL
        await redis.setex(key, ttlSeconds, base64State);
        
        // Add to active rooms index with score as current timestamp
        await redis.zadd(REDIS_ROOM_INDEX, Date.now(), lobbyID);
        
        return true;
    } catch (error) {
        console.error(`Failed to save document ${lobbyID} to Redis:`, error);
        return false;
    }
};

/**
 * Load Yjs document from Redis
 */
export const loadDocumentFromRedis = async (
    lobbyID: string, 
    doc: Y.Doc
): Promise<boolean> => {
    try {
        const redis = getRedisClient();
        const key = `${REDIS_KEY_PREFIX}${lobbyID}${REDIS_STATE_SUFFIX}`;
        
        const base64State = await redis.get(key);
        
        if (!base64State) {
            return false; // Document not found
        }
        
        // Decode and apply state to document
        const state = Buffer.from(base64State, 'base64');
        Y.applyUpdate(doc, state);
        
        return true;
    } catch (error) {
        console.error(`Failed to load document ${lobbyID} from Redis:`, error);
        return false;
    }
};

/**
 * Delete document from Redis
 */
export const deleteDocumentFromRedis = async (lobbyID: string): Promise<boolean> => {
    try {
        const redis = getRedisClient();
        const key = `${REDIS_KEY_PREFIX}${lobbyID}${REDIS_STATE_SUFFIX}`;
        
        await redis.del(key);
        await redis.zrem(REDIS_ROOM_INDEX, lobbyID);
        
        return true;
    } catch (error) {
        console.error(`Failed to delete document ${lobbyID} from Redis:`, error);
        return false;
    }
};

/**
 * Get all active room IDs from Redis
 */
export const getActiveRoomsFromRedis = async (): Promise<string[]> => {
    try {
        const redis = getRedisClient();
        
        // Get all room IDs from sorted set
        const rooms = await redis.zrange(REDIS_ROOM_INDEX, 0, -1);
        
        return rooms;
    } catch (error) {
        console.error('Failed to get active rooms from Redis:', error);
        return [];
    }
};

/**
 * Cleanup old rooms from Redis index
 */
export const cleanupOldRoomsFromRedis = async (
    maxAgeMs: number = 24 * 60 * 60 * 1000 // 24 hours
): Promise<number> => {
    try {
        const redis = getRedisClient();
        const cutoffTime = Date.now() - maxAgeMs;
        
        // Remove rooms older than cutoff time
        const removed = await redis.zremrangebyscore(REDIS_ROOM_INDEX, 0, cutoffTime);
        
        return removed;
    } catch (error) {
        console.error('Failed to cleanup old rooms from Redis:', error);
        return 0;
    }
};

/**
 * Save room metadata to Redis (for quick lookup without loading full document)
 */
export const saveRoomMetadataToRedis = async (
    lobbyID: string,
    metadata: {
        playerCount: number;
        maxPlayers: number;
        status: string;
        hostID: string;
        createdAt: number;
    }
): Promise<boolean> => {
    try {
        const redis = getRedisClient();
        const key = `${REDIS_KEY_PREFIX}${lobbyID}:meta`;
        
        await redis.hmset(key, metadata as any);
        await redis.expire(key, 3600); // 1 hour TTL
        
        return true;
    } catch (error) {
        console.error(`Failed to save room metadata ${lobbyID} to Redis:`, error);
        return false;
    }
};

/**
 * Get room metadata from Redis
 */
export const getRoomMetadataFromRedis = async (
    lobbyID: string
): Promise<Record<string, string> | null> => {
    try {
        const redis = getRedisClient();
        const key = `${REDIS_KEY_PREFIX}${lobbyID}:meta`;
        
        const metadata = await redis.hgetall(key);
        
        if (Object.keys(metadata).length === 0) {
            return null;
        }
        
        return metadata;
    } catch (error) {
        console.error(`Failed to get room metadata ${lobbyID} from Redis:`, error);
        return null;
    }
};

/**
 * Auto-save document periodically
 */
export const startAutoSave = (
    lobbyID: string,
    doc: Y.Doc,
    intervalMs: number = 30000 // 30 seconds
): NodeJS.Timeout => {
    return setInterval(async () => {
        await saveDocumentToRedis(lobbyID, doc);
    }, intervalMs);
};

/**
 * Stop auto-save
 */
export const stopAutoSave = (timer: NodeJS.Timeout): void => {
    clearInterval(timer);
};