import Redis from 'ioredis';
import { config } from '../config/index.js';
import { createChildLogger } from '../utils/logger.js';

const logger = createChildLogger('redis');

const redisConfig = {
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password || undefined,
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
};

export const redis = new Redis(redisConfig);
export const subscriberRedis = new Redis(redisConfig);

redis.on('connect', () => {
  logger.info('Redis connected');
});

redis.on('error', (err: Error) => {
  logger.error({ err }, 'Redis error');
});

export const REDIS_KEYS = {
  ACTIVE_ORDER: (orderId: string) => `order:active:${orderId}`,
  ORDER_SUBSCRIBERS: (orderId: string) => `order:subscribers:${orderId}`,
} as const;

export const setActiveOrder = async (orderId: string, data: object, ttlSeconds = 3600): Promise<void> => {
  await redis.setex(REDIS_KEYS.ACTIVE_ORDER(orderId), ttlSeconds, JSON.stringify(data));
};

export const getActiveOrder = async <T>(orderId: string): Promise<T | null> => {
  const data = await redis.get(REDIS_KEYS.ACTIVE_ORDER(orderId));
  return data ? JSON.parse(data) : null;
};

export const deleteActiveOrder = async (orderId: string): Promise<void> => {
  await redis.del(REDIS_KEYS.ACTIVE_ORDER(orderId));
};

export const closeRedis = async (): Promise<void> => {
  await redis.quit();
  await subscriberRedis.quit();
  logger.info('Redis connections closed');
};
