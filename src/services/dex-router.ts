import { DexProvider, DexQuote, CreateOrderInput } from '../types/order.js';
import { createChildLogger } from '../utils/logger.js';
import { sleep, randomInRange } from '../utils/helpers.js';

const logger = createChildLogger('dex-router');

interface MockPriceConfig {
  basePrice: number;
  baseFee: number;
  priceImpactBase: number;
}

const TOKEN_PRICES: Record<string, number> = {
  SOL: 100.0,
  USDC: 1.0,
  USDT: 1.0,
  RAY: 2.5,
  BONK: 0.00001,
  JUP: 1.2,
  ORCA: 3.5,
  MSOL: 110.0,
};

const DEX_CONFIG: Record<DexProvider, MockPriceConfig> = {
  [DexProvider.RAYDIUM]: {
    basePrice: 1.0,
    baseFee: 0.0025,
    priceImpactBase: 0.001,
  },
  [DexProvider.METEORA]: {
    basePrice: 1.0,
    baseFee: 0.003,
    priceImpactBase: 0.0008,
  },
};

const getTokenPrice = (token: string): number => {
  return TOKEN_PRICES[token.toUpperCase()] ?? 1.0;
};

const calculateSwapPrice = (inputToken: string, outputToken: string): number => {
  const inputPrice = getTokenPrice(inputToken);
  const outputPrice = getTokenPrice(outputToken);
  return inputPrice / outputPrice;
};

const applyPriceVariance = (price: number): number => {
  const variance = randomInRange(-0.05, 0.05);
  return price * (1 + variance);
};

const calculatePriceImpact = (amount: number, baseImpact: number): number => {
  return Math.min(baseImpact * Math.log10(amount + 1), 0.05);
};

const fetchQuoteFromDex = async (
  provider: DexProvider,
  input: CreateOrderInput
): Promise<DexQuote> => {
  const networkDelay = randomInRange(150, 250);
  await sleep(networkDelay);

  const config = DEX_CONFIG[provider];
  const basePrice = calculateSwapPrice(input.inputToken, input.outputToken);
  const priceWithVariance = applyPriceVariance(basePrice);
  
  const priceImpact = calculatePriceImpact(input.amount, config.priceImpactBase);
  const fee = config.baseFee + randomInRange(-0.0005, 0.0005);
  
  const effectivePrice = priceWithVariance * (1 - priceImpact);
  const outputAmount = input.amount * effectivePrice * (1 - fee);

  const quote: DexQuote = {
    provider,
    inputToken: input.inputToken,
    outputToken: input.outputToken,
    inputAmount: input.amount,
    outputAmount,
    price: effectivePrice,
    fee,
    priceImpact,
    estimatedGas: randomInRange(5000, 15000),
  };

  logger.debug({ provider, quote }, `Quote fetched from ${provider}`);
  return quote;
};

export const fetchRaydiumQuote = async (input: CreateOrderInput): Promise<DexQuote> => {
  return fetchQuoteFromDex(DexProvider.RAYDIUM, input);
};

export const fetchMeteoraQuote = async (input: CreateOrderInput): Promise<DexQuote> => {
  return fetchQuoteFromDex(DexProvider.METEORA, input);
};

export const selectBestQuote = (quotes: DexQuote[]): DexQuote => {
  if (quotes.length === 0) {
    throw new Error('No quotes available');
  }

  const sorted = [...quotes].sort((a, b) => {
    const aNetOutput = a.outputAmount;
    const bNetOutput = b.outputAmount;
    return bNetOutput - aNetOutput;
  });

  const best = sorted[0]!;
  
  logger.info(
    {
      selectedProvider: best.provider,
      outputAmount: best.outputAmount,
      price: best.price,
      fee: best.fee,
      allQuotes: quotes.map((q) => ({
        provider: q.provider,
        outputAmount: q.outputAmount,
        price: q.price,
      })),
    },
    'Best quote selected'
  );

  return best;
};

export const routeOrder = async (input: CreateOrderInput): Promise<DexQuote> => {
  logger.info(
    { inputToken: input.inputToken, outputToken: input.outputToken, amount: input.amount },
    'Starting DEX routing'
  );

  const [raydiumQuote, meteoraQuote] = await Promise.all([
    fetchRaydiumQuote(input),
    fetchMeteoraQuote(input),
  ]);

  const bestQuote = selectBestQuote([raydiumQuote, meteoraQuote]);

  logger.info(
    {
      selectedDex: bestQuote.provider,
      raydiumOutput: raydiumQuote.outputAmount,
      meteoraOutput: meteoraQuote.outputAmount,
      difference: Math.abs(raydiumQuote.outputAmount - meteoraQuote.outputAmount),
      differencePercent: (
        (Math.abs(raydiumQuote.outputAmount - meteoraQuote.outputAmount) /
          Math.max(raydiumQuote.outputAmount, meteoraQuote.outputAmount)) *
        100
      ).toFixed(4),
    },
    'Routing decision made'
  );

  return bestQuote;
};

export class MockDexRouter {
  async getQuotes(input: CreateOrderInput): Promise<DexQuote[]> {
    const [raydiumQuote, meteoraQuote] = await Promise.all([
      fetchRaydiumQuote(input),
      fetchMeteoraQuote(input),
    ]);
    return [raydiumQuote, meteoraQuote];
  }

  async getBestRoute(input: CreateOrderInput): Promise<DexQuote> {
    return routeOrder(input);
  }

  selectBestQuote(quotes: DexQuote[]): DexQuote {
    return selectBestQuote(quotes);
  }
}

export const dexRouter = new MockDexRouter();
