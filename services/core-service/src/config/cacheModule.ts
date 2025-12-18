import Redis from 'ioredis';

const redisHost = process.env.REDIS_HOST || 'localhost';
const redisPort = parseInt(process.env.REDIS_PORT || '6397', 10);

class CacheModule {
  private redisClient: Redis;

  constructor() {
    this.redisClient = new Redis({
      host: redisHost, 
      port: redisPort,
      maxRetriesPerRequest: null,
    });

    this.redisClient.on('connect', () => {
      console.log(`[CacheModule] Conectado a Redis en ${redisHost}:${redisPort}`);
    });
    this.redisClient.on('error', (err) => {
      console.error('[CacheModule] Error de Redis:', err);
    });
  }

  async set(key: string, value: string, ttl?: number) {
    try {
      if (ttl) {
        await this.redisClient.setex(key, ttl, value);
      } else {
        await this.redisClient.set(key, value);
      }
    } catch (error) {
      console.error(`[CacheModule] Error en SET ${key}:`, error);
    }
  }

  async get(key: string): Promise<string | null> {
    try {
      return this.redisClient.get(key);
    } catch (error) {
      console.error(`[CacheModule] Error en GET ${key}:`, error);
      return null;
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.redisClient.del(key);
    } catch (error) {
      console.error(`[CacheModule] Error en DEL ${key}:`, error);
    }
  }

  async keys(pattern: string): Promise<string[]> {
    try {
      return this.redisClient.keys(pattern);
    } catch (error) {
      console.error(`[CacheModule] Error en KEYS ${pattern}:`, error);
      return [];
    }
  }

  async mget(keys: string[]): Promise<(string | null)[]> {
    if (keys.length === 0) {
      return [];
    }
    try {
      return this.redisClient.mget(keys);
    } catch (error) {
      console.error(`[CacheModule] Error en MGET:`, error);
      return [];
    }
  }
}

export const cacheModule = new CacheModule();