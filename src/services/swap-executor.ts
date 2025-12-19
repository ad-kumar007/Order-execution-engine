import { DexQuote, ExecutionResult, CreateOrderInput } from '../types/order.js';
import { createChildLogger } from '../utils/logger.js';
import { sleep, randomInRange, generateTxHash, calculatePriceWithSlippage } from '../utils/helpers.js';

const logger = createChildLogger('swap-executor');

const EXECUTION_DELAY_MIN_MS = 2000;
const EXECUTION_DELAY_MAX_MS = 3000;
const FAILURE_RATE = 0.05;

export const executeSwap = async (
  quote: DexQuote,
  order: CreateOrderInput
): Promise<ExecutionResult> => {
  logger.info(
    {
      provider: quote.provider,
      inputAmount: quote.inputAmount,
      expectedOutput: quote.outputAmount,
      slippageTolerance: order.slippageTolerance,
    },
    'Starting swap execution'
  );

  const executionDelay = randomInRange(EXECUTION_DELAY_MIN_MS, EXECUTION_DELAY_MAX_MS);
  await sleep(executionDelay);

  if (Math.random() < FAILURE_RATE) {
    const errors = [
      'Transaction simulation failed: insufficient funds',
      'Slippage tolerance exceeded',
      'Network congestion - transaction dropped',
      'RPC node timeout',
    ];
    const error = errors[Math.floor(Math.random() * errors.length)]!;
    
    logger.error({ error, provider: quote.provider }, 'Swap execution failed');
    
    return {
      success: false,
      error,
    };
  }

  const priceVariance = randomInRange(-0.02, 0.02);
  const executedPrice = quote.price * (1 + priceVariance);
  
  const maxAcceptablePrice = calculatePriceWithSlippage(
    quote.price,
    order.slippageTolerance,
    order.side === 'buy'
  );

  const isBuy = order.side === 'buy';
  const slippageExceeded = isBuy
    ? executedPrice > maxAcceptablePrice
    : executedPrice < maxAcceptablePrice;

  if (slippageExceeded) {
    logger.warn(
      {
        executedPrice,
        maxAcceptablePrice,
        slippageTolerance: order.slippageTolerance,
      },
      'Slippage tolerance exceeded'
    );

    return {
      success: false,
      error: `Slippage tolerance exceeded: executed price ${executedPrice.toFixed(6)} vs max ${maxAcceptablePrice.toFixed(6)}`,
    };
  }

  const txHash = generateTxHash();

  logger.info(
    {
      txHash,
      executedPrice,
      quotedPrice: quote.price,
      priceVariance: (priceVariance * 100).toFixed(4) + '%',
      executionTime: executionDelay,
    },
    'Swap executed successfully'
  );

  return {
    success: true,
    txHash,
    executedPrice,
  };
};

export class MockSwapExecutor {
  async execute(quote: DexQuote, order: CreateOrderInput): Promise<ExecutionResult> {
    return executeSwap(quote, order);
  }
}

export const swapExecutor = new MockSwapExecutor();
