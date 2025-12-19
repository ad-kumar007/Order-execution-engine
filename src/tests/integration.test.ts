import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OrderStatus, CreateOrderInput } from '../types/order.js';
import { createStatusUpdate } from '../services/order-service.js';

vi.mock('../utils/logger.js', () => ({
  createChildLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

vi.mock('../db/pool.js', () => ({
  pool: {
    query: vi.fn(),
  },
}));

vi.mock('../services/redis.js', () => ({
  setActiveOrder: vi.fn(),
  getActiveOrder: vi.fn(),
  deleteActiveOrder: vi.fn(),
}));

describe('Order Lifecycle Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Status Update Creation', () => {
    it('should create status update with correct structure', () => {
      const orderId = 'order_test123';
      const status = OrderStatus.PENDING;

      const update = createStatusUpdate(orderId, status);

      expect(update.orderId).toBe(orderId);
      expect(update.status).toBe(status);
      expect(update.timestamp).toBeDefined();
      expect(new Date(update.timestamp).getTime()).not.toBeNaN();
    });

    it('should include metadata when provided', () => {
      const orderId = 'order_test123';
      const status = OrderStatus.CONFIRMED;
      const metadata = {
        txHash: 'abc123def456',
        executedPrice: 99.5,
      };

      const update = createStatusUpdate(orderId, status, metadata);

      expect(update.metadata).toEqual(metadata);
    });

    it('should create updates for all lifecycle stages', () => {
      const orderId = 'order_test123';
      const stages = [
        OrderStatus.PENDING,
        OrderStatus.ROUTING,
        OrderStatus.BUILDING,
        OrderStatus.SUBMITTED,
        OrderStatus.CONFIRMED,
      ];

      const updates = stages.map((status) => createStatusUpdate(orderId, status));

      expect(updates).toHaveLength(5);
      updates.forEach((update, index) => {
        expect(update.status).toBe(stages[index]);
      });
    });
  });

  describe('Order Flow Simulation', () => {
    it('should simulate complete order execution flow', async () => {
      const order: CreateOrderInput = {
        inputToken: 'SOL',
        outputToken: 'USDC',
        amount: 10,
        side: 'sell',
        slippageTolerance: 1,
        walletAddress: 'test-wallet',
      };

      const { routeOrder } = await import('../services/dex-router.js');
      const { executeSwap } = await import('../services/swap-executor.js');

      const quote = await routeOrder(order);
      expect(quote).toBeDefined();
      expect(quote.outputAmount).toBeGreaterThan(0);

      const result = await executeSwap(quote, order);
      expect(result).toBeDefined();
      expect(typeof result.success).toBe('boolean');
    });
  });

  describe('Error Handling', () => {
    it('should create failed status update with error', () => {
      const orderId = 'order_test123';
      const errorMessage = 'Transaction simulation failed';

      const update = createStatusUpdate(orderId, OrderStatus.FAILED, {
        error: errorMessage,
      });

      expect(update.status).toBe(OrderStatus.FAILED);
      expect(update.metadata?.error).toBe(errorMessage);
    });
  });
});

describe('Concurrent Order Processing', () => {
  it('should handle multiple orders concurrently', async () => {
    const { routeOrder } = await import('../services/dex-router.js');

    const orders: CreateOrderInput[] = Array.from({ length: 5 }, (_, i) => ({
      inputToken: 'SOL',
      outputToken: 'USDC',
      amount: 10 + i,
      side: 'sell' as const,
      slippageTolerance: 1,
      walletAddress: `wallet_${i}`,
    }));

    const results = await Promise.all(orders.map((order) => routeOrder(order)));

    expect(results).toHaveLength(5);
    results.forEach((quote) => {
      expect(quote.outputAmount).toBeGreaterThan(0);
    });
  });
});
