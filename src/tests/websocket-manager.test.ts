import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'events';
import { OrderStatus, OrderStatusUpdate } from '../types/order.js';

vi.mock('../utils/logger.js', () => ({
  createChildLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

class MockWebSocket extends EventEmitter {
  readyState = 1;
  static OPEN = 1;
  orderId?: string;
  isAlive?: boolean;
  sentMessages: string[] = [];

  send(message: string, callback?: (err?: Error) => void) {
    this.sentMessages.push(message);
    if (callback) callback();
  }

  ping() {
    this.emit('pong');
  }

  close() {
    this.emit('close');
  }

  terminate() {
    this.emit('close');
  }
}

vi.mock('ws', () => ({
  WebSocket: MockWebSocket,
}));

describe('WebSocket Manager', () => {
  let wsManager: typeof import('../services/websocket-manager.js').wsManager;

  beforeEach(async () => {
    vi.resetModules();
    const module = await import('../services/websocket-manager.js');
    wsManager = module.wsManager;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('subscribe', () => {
    it('should add client to order subscribers', () => {
      const client = new MockWebSocket() as unknown as Parameters<typeof wsManager.subscribe>[1];
      const orderId = 'order_123';

      wsManager.subscribe(orderId, client);

      expect(wsManager.getClientCount(orderId)).toBe(1);
    });

    it('should handle multiple clients for same order', () => {
      const client1 = new MockWebSocket() as unknown as Parameters<typeof wsManager.subscribe>[1];
      const client2 = new MockWebSocket() as unknown as Parameters<typeof wsManager.subscribe>[1];
      const orderId = 'order_123';

      wsManager.subscribe(orderId, client1);
      wsManager.subscribe(orderId, client2);

      expect(wsManager.getClientCount(orderId)).toBe(2);
    });
  });

  describe('broadcast', () => {
    it('should send message to all subscribed clients', () => {
      const client1 = new MockWebSocket();
      const client2 = new MockWebSocket();
      const orderId = 'order_123';

      wsManager.subscribe(orderId, client1 as unknown as Parameters<typeof wsManager.subscribe>[1]);
      wsManager.subscribe(orderId, client2 as unknown as Parameters<typeof wsManager.subscribe>[1]);

      const update: OrderStatusUpdate = {
        orderId,
        status: OrderStatus.CONFIRMED,
        timestamp: new Date().toISOString(),
        metadata: { txHash: 'abc123' },
      };

      wsManager.broadcast(orderId, update);

      expect(client1.sentMessages).toHaveLength(1);
      expect(client2.sentMessages).toHaveLength(1);
      expect(JSON.parse(client1.sentMessages[0]!)).toEqual(update);
    });

    it('should not fail when no clients subscribed', () => {
      const update: OrderStatusUpdate = {
        orderId: 'order_nonexistent',
        status: OrderStatus.PENDING,
        timestamp: new Date().toISOString(),
      };

      expect(() => wsManager.broadcast('order_nonexistent', update)).not.toThrow();
    });
  });

  describe('getClientCount', () => {
    it('should return 0 for non-existent order', () => {
      expect(wsManager.getClientCount('order_nonexistent')).toBe(0);
    });
  });

  describe('getTotalClientCount', () => {
    it('should return total across all orders', () => {
      const client1 = new MockWebSocket() as unknown as Parameters<typeof wsManager.subscribe>[1];
      const client2 = new MockWebSocket() as unknown as Parameters<typeof wsManager.subscribe>[1];
      const client3 = new MockWebSocket() as unknown as Parameters<typeof wsManager.subscribe>[1];

      wsManager.subscribe('order_1', client1);
      wsManager.subscribe('order_2', client2);
      wsManager.subscribe('order_2', client3);

      expect(wsManager.getTotalClientCount()).toBe(3);
    });
  });
});
