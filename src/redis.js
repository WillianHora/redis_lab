import { createClient } from 'redis';

const url = process.env.REDIS_URL || 'redis://localhost:6379';
export const redis = createClient({ url, socket: { reconnectStrategy: (retries) => Math.min(retries * 200, 3000) } });

redis.on('error', (error) => {
  if (redis.isOpen) console.error('[Redis]', error.message);
});

export async function connectRedis() {
  if (!redis.isOpen) await redis.connect();
}
