import { describe, it, expect } from 'vitest';
import { createOrderSchema, OrderStatus, OrderSide, DexProvider } from '../types/order.js';

describe('Order Types', () => {
  describe('createOrderSchema validation', () => {
    it('should validate valid order input', () => {
      const validInput = {
        inputToken: 'SOL',
        outputToken: 'USDC',
        amount: 10,
        side: 'buy',
        slippageTolerance: 1,
        walletAddress: 'wallet123',
      };

      const result = createOrderSchema.safeParse(validInput);

      expect(result.success).toBe(true);
    });

    it('should reject empty input token', () => {
      const invalidInput = {
        inputToken: '',
        outputToken: 'USDC',
        amount: 10,
        side: 'buy',
        walletAddress: 'wallet123',
      };

      const result = createOrderSchema.safeParse(invalidInput);

      expect(result.success).toBe(false);
    });

    it('should reject negative amount', () => {
      const invalidInput = {
        inputToken: 'SOL',
        outputToken: 'USDC',
        amount: -10,
        side: 'buy',
        walletAddress: 'wallet123',
      };

      const result = createOrderSchema.safeParse(invalidInput);

      expect(result.success).toBe(false);
    });

    it('should reject invalid side', () => {
      const invalidInput = {
        inputToken: 'SOL',
        outputToken: 'USDC',
        amount: 10,
        side: 'invalid',
        walletAddress: 'wallet123',
      };

      const result = createOrderSchema.safeParse(invalidInput);

      expect(result.success).toBe(false);
    });

    it('should use default slippage tolerance', () => {
      const input = {
        inputToken: 'SOL',
        outputToken: 'USDC',
        amount: 10,
        side: 'sell',
        walletAddress: 'wallet123',
      };

      const result = createOrderSchema.safeParse(input);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.slippageTolerance).toBe(1);
      }
    });

    it('should reject slippage over 100%', () => {
      const invalidInput = {
        inputToken: 'SOL',
        outputToken: 'USDC',
        amount: 10,
        side: 'buy',
        slippageTolerance: 150,
        walletAddress: 'wallet123',
      };

      const result = createOrderSchema.safeParse(invalidInput);

      expect(result.success).toBe(false);
    });
  });

  describe('OrderStatus enum', () => {
    it('should have all required statuses', () => {
      expect(OrderStatus.PENDING).toBe('pending');
      expect(OrderStatus.ROUTING).toBe('routing');
      expect(OrderStatus.BUILDING).toBe('building');
      expect(OrderStatus.SUBMITTED).toBe('submitted');
      expect(OrderStatus.CONFIRMED).toBe('confirmed');
      expect(OrderStatus.FAILED).toBe('failed');
    });
  });

  describe('OrderSide enum', () => {
    it('should have buy and sell', () => {
      expect(OrderSide.BUY).toBe('buy');
      expect(OrderSide.SELL).toBe('sell');
    });
  });

  describe('DexProvider enum', () => {
    it('should have Raydium and Meteora', () => {
      expect(DexProvider.RAYDIUM).toBe('raydium');
      expect(DexProvider.METEORA).toBe('meteora');
    });
  });
});
