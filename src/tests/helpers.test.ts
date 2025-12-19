import { describe, it, expect } from 'vitest';
import {
  generateOrderId,
  generateTxHash,
  sleep,
  randomInRange,
  randomIntInRange,
  formatTimestamp,
  calculatePriceWithSlippage,
} from '../utils/helpers.js';

describe('Helper Functions', () => {
  describe('generateOrderId', () => {
    it('should generate unique order IDs', () => {
      const id1 = generateOrderId();
      const id2 = generateOrderId();

      expect(id1).not.toBe(id2);
    });

    it('should have correct format', () => {
      const id = generateOrderId();

      expect(id).toMatch(/^order_[a-f0-9]{16}$/);
    });

    it('should start with "order_" prefix', () => {
      const id = generateOrderId();

      expect(id.startsWith('order_')).toBe(true);
    });
  });

  describe('generateTxHash', () => {
    it('should generate 64 character hex string', () => {
      const hash = generateTxHash();

      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('should generate unique hashes', () => {
      const hash1 = generateTxHash();
      const hash2 = generateTxHash();

      expect(hash1).not.toBe(hash2);
    });
  });

  describe('sleep', () => {
    it('should delay execution', async () => {
      const start = Date.now();
      await sleep(100);
      const duration = Date.now() - start;

      expect(duration).toBeGreaterThanOrEqual(90);
      expect(duration).toBeLessThan(200);
    });
  });

  describe('randomInRange', () => {
    it('should return value within range', () => {
      for (let i = 0; i < 100; i++) {
        const value = randomInRange(10, 20);
        expect(value).toBeGreaterThanOrEqual(10);
        expect(value).toBeLessThanOrEqual(20);
      }
    });

    it('should handle negative ranges', () => {
      const value = randomInRange(-10, -5);
      expect(value).toBeGreaterThanOrEqual(-10);
      expect(value).toBeLessThanOrEqual(-5);
    });
  });

  describe('randomIntInRange', () => {
    it('should return integer within range', () => {
      for (let i = 0; i < 100; i++) {
        const value = randomIntInRange(1, 10);
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(1);
        expect(value).toBeLessThanOrEqual(10);
      }
    });
  });

  describe('formatTimestamp', () => {
    it('should return ISO format string', () => {
      const timestamp = formatTimestamp();

      expect(timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}.\d{3}Z$/);
    });

    it('should format provided date', () => {
      const date = new Date('2024-01-15T10:30:00.000Z');
      const timestamp = formatTimestamp(date);

      expect(timestamp).toBe('2024-01-15T10:30:00.000Z');
    });
  });

  describe('calculatePriceWithSlippage', () => {
    it('should increase price for buy orders', () => {
      const price = 100;
      const slippage = 1;
      const result = calculatePriceWithSlippage(price, slippage, true);

      expect(result).toBe(101);
    });

    it('should decrease price for sell orders', () => {
      const price = 100;
      const slippage = 1;
      const result = calculatePriceWithSlippage(price, slippage, false);

      expect(result).toBe(99);
    });

    it('should handle zero slippage', () => {
      const price = 100;
      const result = calculatePriceWithSlippage(price, 0, true);

      expect(result).toBe(100);
    });

    it('should handle large slippage', () => {
      const price = 100;
      const result = calculatePriceWithSlippage(price, 50, true);

      expect(result).toBe(150);
    });
  });
});
