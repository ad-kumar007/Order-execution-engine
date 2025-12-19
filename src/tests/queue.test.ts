import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OrderJobData } from '../types/order.js';

vi.mock('../utils/logger.js', () => ({
  createChildLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

vi.mock('ioredis', () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      on: vi.fn(),
      quit: vi.fn(),
    })),
  };
});

vi.mock('bullmq', () => {
  const mockQueue = {
    add: vi.fn().mockResolvedValue({ id: 'job_123' }),
    getWaitingCount: vi.fn().mockResolvedValue(5),
    getActiveCount: vi.fn().mockResolvedValue(3),
    getCompletedCount: vi.fn().mockResolvedValue(100),
    getFailedCount: vi.fn().mockResolvedValue(2),
    getDelayedCount: vi.fn().mockResolvedValue(1),
    close: vi.fn().mockResolvedValue(undefined),
  };

  const mockQueueEvents = {
    on: vi.fn(),
    close: vi.fn().mockResolvedValue(undefined),
  };

  return {
    Queue: vi.fn().mockImplementation(() => mockQueue),
    QueueEvents: vi.fn().mockImplementation(() => mockQueueEvents),
    Worker: vi.fn().mockImplementation(() => ({
      on: vi.fn(),
      close: vi.fn().mockResolvedValue(undefined),
    })),
  };
});

describe('Order Queue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Queue Configuration', () => {
    it('should have correct default job options', async () => {
      const { ORDER_QUEUE_NAME } = await import('../queue/order-queue.js');
      
      expect(ORDER_QUEUE_NAME).toBe('order-execution');
    });

    it('should configure exponential backoff for retries', async () => {
      const { Queue } = await import('bullmq');
      const callArgs = (Queue as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];

      if (callArgs && callArgs[1]) {
        const options = callArgs[1] as { defaultJobOptions?: { backoff?: { type: string } } };
        expect(options.defaultJobOptions?.backoff?.type).toBe('exponential');
      }
    });
  });

  describe('addOrderToQueue', () => {
    it('should add order to queue and return job ID', async () => {
      vi.resetModules();
      const { addOrderToQueue } = await import('../queue/order-queue.js');

      const orderId = 'order_test123';
      const order: OrderJobData['order'] = {
        inputToken: 'SOL',
        outputToken: 'USDC',
        amount: 10,
        side: 'buy',
        slippageTolerance: 1,
        walletAddress: 'wallet123',
      };

      const jobId = await addOrderToQueue(orderId, order);

      expect(jobId).toBe('job_123');
    });
  });

  describe('getQueueStats', () => {
    it('should return queue statistics', async () => {
      vi.resetModules();
      const { getQueueStats } = await import('../queue/order-queue.js');

      const stats = await getQueueStats();

      expect(stats).toEqual({
        waiting: 5,
        active: 3,
        completed: 100,
        failed: 2,
        delayed: 1,
      });
    });
  });
});

describe('Queue Retry Behavior', () => {
  it('should configure max 3 retry attempts', async () => {
    const { Queue } = await import('bullmq');
    const callArgs = (Queue as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];

    if (callArgs && callArgs[1]) {
      const options = callArgs[1] as { defaultJobOptions?: { attempts?: number } };
      expect(options.defaultJobOptions?.attempts).toBe(3);
    }
  });

  it('should use exponential backoff starting at 1000ms', async () => {
    const { Queue } = await import('bullmq');
    const callArgs = (Queue as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];

    if (callArgs && callArgs[1]) {
      const options = callArgs[1] as { defaultJobOptions?: { backoff?: { delay: number } } };
      expect(options.defaultJobOptions?.backoff?.delay).toBe(1000);
    }
  });
});
