import { Worker, Job } from 'bullmq';
import { redis } from '../services/redis.js';
import { ORDER_QUEUE_NAME } from './order-queue.js';
import { OrderJobData, OrderStatus } from '../types/order.js';
import { updateOrder, createStatusUpdate } from '../services/order-service.js';
import { routeOrder } from '../services/dex-router.js';
import { executeSwap } from '../services/swap-executor.js';
import { wsManager } from '../services/websocket-manager.js';
import { config } from '../config/index.js';
import { createChildLogger } from '../utils/logger.js';

const logger = createChildLogger('order-worker');

const emitStatus = (orderId: string, status: OrderStatus, metadata?: Record<string, unknown>) => {
  const update = createStatusUpdate(orderId, status, metadata);
  wsManager.broadcast(orderId, update);
  logger.info({ orderId, status, metadata }, 'Status update emitted');
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const processOrder = async (job: Job<OrderJobData>): Promise<void> => {
  const { orderId, order } = job.data;
  const attemptNumber = job.attemptsMade + 1;

  logger.info({ orderId, attempt: attemptNumber }, 'Processing order');

  // Delay to allow WebSocket connections to establish before processing
  await sleep(1500);

  try {
    await updateOrder(orderId, { status: OrderStatus.ROUTING });
    emitStatus(orderId, OrderStatus.ROUTING, { attempt: attemptNumber });

    const quote = await routeOrder(order);

    await updateOrder(orderId, {
      status: OrderStatus.BUILDING,
      dexProvider: quote.provider,
      quotedPrice: quote.price,
    });
    emitStatus(orderId, OrderStatus.BUILDING, {
      dexProvider: quote.provider,
      quotedPrice: quote.price,
    });

    await updateOrder(orderId, { status: OrderStatus.SUBMITTED });
    emitStatus(orderId, OrderStatus.SUBMITTED);

    const result = await executeSwap(quote, order);

    if (!result.success) {
      throw new Error(result.error ?? 'Swap execution failed');
    }

    await updateOrder(orderId, {
      status: OrderStatus.CONFIRMED,
      executedPrice: result.executedPrice,
      txHash: result.txHash,
    });
    emitStatus(orderId, OrderStatus.CONFIRMED, {
      txHash: result.txHash,
      executedPrice: result.executedPrice,
    });

    logger.info({ orderId, txHash: result.txHash }, 'Order executed successfully');
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const isLastAttempt = attemptNumber >= config.queue.maxRetryAttempts;

    logger.error({ orderId, error: errorMessage, attempt: attemptNumber, isLastAttempt }, 'Order processing failed');

    if (isLastAttempt) {
      await updateOrder(orderId, {
        status: OrderStatus.FAILED,
        error: errorMessage,
      });
      emitStatus(orderId, OrderStatus.FAILED, { error: errorMessage });
    }

    throw error;
  }
};

export const createOrderWorker = (): Worker<OrderJobData> => {
  const worker = new Worker<OrderJobData>(ORDER_QUEUE_NAME, processOrder, {
    connection: redis,
    concurrency: config.queue.concurrency,
    limiter: {
      max: 100,
      duration: 60000,
    },
  });

  worker.on('completed', (job: Job<OrderJobData>) => {
    logger.info({ jobId: job.id, orderId: job.data.orderId }, 'Worker completed job');
  });

  worker.on('failed', (job: Job<OrderJobData> | undefined, err: Error) => {
    logger.error(
      { jobId: job?.id, orderId: job?.data.orderId, error: err.message },
      'Worker job failed'
    );
  });

  worker.on('error', (err: Error) => {
    logger.error({ error: err.message }, 'Worker error');
  });

  worker.on('stalled', (jobId: string) => {
    logger.warn({ jobId }, 'Worker job stalled');
  });

  logger.info({ concurrency: config.queue.concurrency }, 'Order worker started');

  return worker;
};

export const closeWorker = async (worker: Worker): Promise<void> => {
  await worker.close();
  logger.info('Order worker closed');
};
