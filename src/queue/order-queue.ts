import { Queue, QueueEvents } from 'bullmq';
import { redis } from '../services/redis.js';
import { OrderJobData } from '../types/order.js';
import { createChildLogger } from '../utils/logger.js';

const logger = createChildLogger('order-queue');

export const ORDER_QUEUE_NAME = 'order-execution';

export const orderQueue = new Queue<OrderJobData>(ORDER_QUEUE_NAME, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: {
      count: 1000,
      age: 24 * 60 * 60,
    },
    removeOnFail: {
      count: 5000,
      age: 7 * 24 * 60 * 60,
    },
  },
});

export const queueEvents = new QueueEvents(ORDER_QUEUE_NAME, {
  connection: redis,
});

queueEvents.on('completed', ({ jobId }: { jobId: string }) => {
  logger.info({ jobId }, 'Job completed');
});

queueEvents.on('failed', ({ jobId, failedReason }: { jobId: string; failedReason: string }) => {
  logger.error({ jobId, failedReason }, 'Job failed');
});

queueEvents.on('stalled', ({ jobId }: { jobId: string }) => {
  logger.warn({ jobId }, 'Job stalled');
});

export const addOrderToQueue = async (orderId: string, order: OrderJobData['order']): Promise<string> => {
  const job = await orderQueue.add(
    'execute-order',
    { orderId, order },
    {
      jobId: orderId,
    }
  );

  logger.info({ orderId, jobId: job.id }, 'Order added to queue');
  return job.id!;
};

export const getQueueStats = async () => {
  const [waiting, active, completed, failed, delayed] = await Promise.all([
    orderQueue.getWaitingCount(),
    orderQueue.getActiveCount(),
    orderQueue.getCompletedCount(),
    orderQueue.getFailedCount(),
    orderQueue.getDelayedCount(),
  ]);

  return { waiting, active, completed, failed, delayed };
};

export const closeQueue = async (): Promise<void> => {
  await orderQueue.close();
  await queueEvents.close();
  logger.info('Order queue closed');
};
