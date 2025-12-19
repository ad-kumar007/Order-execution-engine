import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  fetchRaydiumQuote,
  fetchMeteoraQuote,
  selectBestQuote,
  routeOrder,
  MockDexRouter,
} from '../services/dex-router.js';
import { DexProvider, DexQuote, CreateOrderInput } from '../types/order.js';

vi.mock('../utils/logger.js', () => ({
  createChildLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

const mockOrderInput: CreateOrderInput = {
  inputToken: 'SOL',
  outputToken: 'USDC',
  amount: 10,
  side: 'sell',
  slippageTolerance: 1,
  walletAddress: 'test-wallet-address',
};

describe('DEX Router', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('fetchRaydiumQuote', () => {
    it('should return a valid quote from Raydium', async () => {
      const quote = await fetchRaydiumQuote(mockOrderInput);

      expect(quote).toBeDefined();
      expect(quote.provider).toBe(DexProvider.RAYDIUM);
      expect(quote.inputToken).toBe('SOL');
      expect(quote.outputToken).toBe('USDC');
      expect(quote.inputAmount).toBe(10);
      expect(quote.outputAmount).toBeGreaterThan(0);
      expect(quote.price).toBeGreaterThan(0);
      expect(quote.fee).toBeGreaterThan(0);
      expect(quote.priceImpact).toBeGreaterThanOrEqual(0);
    });

    it('should include realistic fee structure', async () => {
      const quote = await fetchRaydiumQuote(mockOrderInput);

      expect(quote.fee).toBeGreaterThanOrEqual(0.001);
      expect(quote.fee).toBeLessThanOrEqual(0.01);
    });
  });

  describe('fetchMeteoraQuote', () => {
    it('should return a valid quote from Meteora', async () => {
      const quote = await fetchMeteoraQuote(mockOrderInput);

      expect(quote).toBeDefined();
      expect(quote.provider).toBe(DexProvider.METEORA);
      expect(quote.inputToken).toBe('SOL');
      expect(quote.outputToken).toBe('USDC');
      expect(quote.inputAmount).toBe(10);
      expect(quote.outputAmount).toBeGreaterThan(0);
    });

    it('should have different pricing than Raydium due to variance', async () => {
      const raydiumQuote = await fetchRaydiumQuote(mockOrderInput);
      const meteoraQuote = await fetchMeteoraQuote(mockOrderInput);

      expect(raydiumQuote.outputAmount).not.toBe(meteoraQuote.outputAmount);
    });
  });

  describe('selectBestQuote', () => {
    it('should select the quote with highest output amount', () => {
      const quotes: DexQuote[] = [
        {
          provider: DexProvider.RAYDIUM,
          inputToken: 'SOL',
          outputToken: 'USDC',
          inputAmount: 10,
          outputAmount: 950,
          price: 100,
          fee: 0.0025,
          priceImpact: 0.001,
          estimatedGas: 10000,
        },
        {
          provider: DexProvider.METEORA,
          inputToken: 'SOL',
          outputToken: 'USDC',
          inputAmount: 10,
          outputAmount: 960,
          price: 101,
          fee: 0.003,
          priceImpact: 0.0008,
          estimatedGas: 12000,
        },
      ];

      const best = selectBestQuote(quotes);

      expect(best.provider).toBe(DexProvider.METEORA);
      expect(best.outputAmount).toBe(960);
    });

    it('should throw error when no quotes available', () => {
      expect(() => selectBestQuote([])).toThrow('No quotes available');
    });

    it('should handle single quote', () => {
      const quotes: DexQuote[] = [
        {
          provider: DexProvider.RAYDIUM,
          inputToken: 'SOL',
          outputToken: 'USDC',
          inputAmount: 10,
          outputAmount: 950,
          price: 100,
          fee: 0.0025,
          priceImpact: 0.001,
          estimatedGas: 10000,
        },
      ];

      const best = selectBestQuote(quotes);

      expect(best.provider).toBe(DexProvider.RAYDIUM);
    });
  });

  describe('routeOrder', () => {
    it('should fetch quotes from both DEXes and select best', async () => {
      const result = await routeOrder(mockOrderInput);

      expect(result).toBeDefined();
      expect([DexProvider.RAYDIUM, DexProvider.METEORA]).toContain(result.provider);
      expect(result.outputAmount).toBeGreaterThan(0);
    });

    it('should handle different token pairs', async () => {
      const input: CreateOrderInput = {
        inputToken: 'USDC',
        outputToken: 'RAY',
        amount: 100,
        side: 'buy',
        slippageTolerance: 2,
        walletAddress: 'test-wallet',
      };

      const result = await routeOrder(input);

      expect(result.inputToken).toBe('USDC');
      expect(result.outputToken).toBe('RAY');
    });
  });

  describe('MockDexRouter class', () => {
    it('should get quotes from both DEXes', async () => {
      const router = new MockDexRouter();
      const quotes = await router.getQuotes(mockOrderInput);

      expect(quotes).toHaveLength(2);
      expect(quotes.map((q) => q.provider)).toContain(DexProvider.RAYDIUM);
      expect(quotes.map((q) => q.provider)).toContain(DexProvider.METEORA);
    });

    it('should get best route', async () => {
      const router = new MockDexRouter();
      const best = await router.getBestRoute(mockOrderInput);

      expect(best).toBeDefined();
      expect(best.outputAmount).toBeGreaterThan(0);
    });
  });
});
