import Redis from 'ioredis';

// Redis client singleton
let redisClient: Redis | null = null;

export const getRedisClient = (): Redis => {
    if (!redisClient) {
        // @ts-ignore
        redisClient = new Redis({
            host: process.env.REDIS_HOST || 'localhost',
            port: parseInt(process.env.REDIS_PORT || '6379'),
            password: process.env.REDIS_PASSWORD,
            username: process.env.REDIS_USERNAME || undefined,
            retryStrategy: (times) => {
                const delay = Math.min(times * 50, 2000);
                return delay;
            },
            maxRetriesPerRequest: 3,
        });

        redisClient.on('connect', () => {
            console.log('Redis client connected');
        });

        redisClient.on('error', (err) => {
            console.error('Redis client error:', err);
        });
    }

    return redisClient;
};

export const closeRedisClient = async (): Promise<void> => {
    if (redisClient) {
        await redisClient.quit();
        redisClient = null;
    }
};