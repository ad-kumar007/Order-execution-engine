import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { testConnection } from '../db/pool.js';
import { redis } from '../services/redis.js';
import { getQueueStats } from '../queue/order-queue.js';
import { wsManager } from '../services/websocket-manager.js';

export const healthRoutes = async (fastify: FastifyInstance): Promise<void> => {
  fastify.get('/health', async (_request: FastifyRequest, reply: FastifyReply) => {
    return reply.status(200).send({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  fastify.get('/health/detailed', async (_request: FastifyRequest, reply: FastifyReply) => {
    const [dbHealthy, redisStatus, queueStats] = await Promise.all([
      testConnection().catch(() => false),
      redis.ping().then(() => 'connected').catch(() => 'disconnected'),
      getQueueStats().catch(() => null),
    ]);

    const wsConnections = wsManager.getTotalClientCount();

    const isHealthy = dbHealthy && redisStatus === 'connected';

    return reply.status(isHealthy ? 200 : 503).send({
      status: isHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      services: {
        database: dbHealthy ? 'connected' : 'disconnected',
        redis: redisStatus,
        queue: queueStats,
        websocket: {
          activeConnections: wsConnections,
        },
      },
    });
  });

  fastify.get('/ready', async (_request: FastifyRequest, reply: FastifyReply) => {
    const dbHealthy = await testConnection().catch(() => false);
    const redisHealthy = await redis.ping().then(() => true).catch(() => false);

    if (dbHealthy && redisHealthy) {
      return reply.status(200).send({ ready: true });
    }

    return reply.status(503).send({ ready: false });
  });
};
