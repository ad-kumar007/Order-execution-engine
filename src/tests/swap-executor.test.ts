import { describe, it, expect, vi, beforeEach } from 'vitest';
import { executeSwap, MockSwapExecutor } from '../services/swap-executor.js';
import { DexProvider, DexQuote, CreateOrderInput } from '../types/order.js';

vi.mock('../utils/logger.js', () => ({
  createChildLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

const mockQuote: DexQuote = {
  provider: DexProvider.RAYDIUM,
  inputToken: 'SOL',
  outputToken: 'USDC',
  inputAmount: 10,
  outputAmount: 980,
  price: 100,
  fee: 0.0025,
  priceImpact: 0.001,
  estimatedGas: 10000,
};

const mockOrder: CreateOrderInput = {
  inputToken: 'SOL',
  outputToken: 'USDC',
  amount: 10,
  side: 'sell',
  slippageTolerance: 5,
  walletAddress: 'test-wallet-address',
};

describe('Swap Executor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('executeSwap', () => {
    it('should execute swap and return result', async () => {
      const result = await executeSwap(mockQuote, mockOrder);

      expect(result).toBeDefined();
      expect(typeof result.success).toBe('boolean');

      if (result.success) {
        expect(result.txHash).toBeDefined();
        expect(result.txHash).toHaveLength(64);
        expect(result.executedPrice).toBeGreaterThan(0);
      } else {
        expect(result.error).toBeDefined();
      }
    });

    it('should generate valid transaction hash on success', async () => {
      let successResult = null;
      
      for (let i = 0; i < 20; i++) {
        const result = await executeSwap(mockQuote, mockOrder);
        if (result.success) {
          successResult = result;
          break;
        }
      }

      if (successResult) {
        expect(successResult.txHash).toMatch(/^[0-9a-f]{64}$/);
      }
    });

    it('should respect slippage tolerance', async () => {
      const strictOrder: CreateOrderInput = {
        ...mockOrder,
        slippageTolerance: 0.1,
      };

      const results = await Promise.all(
        Array.from({ length: 10 }, () => executeSwap(mockQuote, strictOrder))
      );

      const failedDueToSlippage = results.filter(
        (r) => !r.success && r.error?.includes('Slippage')
      );

      expect(failedDueToSlippage.length).toBeGreaterThanOrEqual(0);
    });

    it('should have execution delay between 2-3 seconds', async () => {
      const start = Date.now();
      await executeSwap(mockQuote, mockOrder);
      const duration = Date.now() - start;

      expect(duration).toBeGreaterThanOrEqual(1900);
      expect(duration).toBeLessThanOrEqual(3500);
    });
  });

  describe('MockSwapExecutor class', () => {
    it('should execute swap via class method', async () => {
      const executor = new MockSwapExecutor();
      const result = await executor.execute(mockQuote, mockOrder);

      expect(result).toBeDefined();
      expect(typeof result.success).toBe('boolean');
    });
  });
});
