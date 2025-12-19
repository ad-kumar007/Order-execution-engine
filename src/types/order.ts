import { z } from 'zod';

export const OrderStatus = {
  PENDING: 'pending',
  ROUTING: 'routing',
  BUILDING: 'building',
  SUBMITTED: 'submitted',
  CONFIRMED: 'confirmed',
  FAILED: 'failed',
} as const;

export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const OrderSide = {
  BUY: 'buy',
  SELL: 'sell',
} as const;

export type OrderSide = (typeof OrderSide)[keyof typeof OrderSide];

export const DexProvider = {
  RAYDIUM: 'raydium',
  METEORA: 'meteora',
} as const;

export type DexProvider = (typeof DexProvider)[keyof typeof DexProvider];

export const createOrderSchema = z.object({
  inputToken: z.string().min(1, 'Input token is required'),
  outputToken: z.string().min(1, 'Output token is required'),
  amount: z.number().positive('Amount must be positive'),
  side: z.enum(['buy', 'sell']),
  slippageTolerance: z.number().min(0).max(100).default(1),
  walletAddress: z.string().min(1, 'Wallet address is required'),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export interface Order {
  id: string;
  inputToken: string;
  outputToken: string;
  amount: number;
  side: OrderSide;
  slippageTolerance: number;
  walletAddress: string;
  status: OrderStatus;
  dexProvider?: DexProvider;
  quotedPrice?: number;
  executedPrice?: number;
  txHash?: string;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DexQuote {
  provider: DexProvider;
  inputToken: string;
  outputToken: string;
  inputAmount: number;
  outputAmount: number;
  price: number;
  fee: number;
  priceImpact: number;
  estimatedGas: number;
}

export interface ExecutionResult {
  success: boolean;
  txHash?: string;
  executedPrice?: number;
  error?: string;
}

export interface OrderStatusUpdate {
  orderId: string;
  status: OrderStatus;
  timestamp: string;
  metadata?: {
    dexProvider?: DexProvider;
    quotedPrice?: number;
    executedPrice?: number;
    txHash?: string;
    error?: string;
    attempt?: number;
  };
}

export interface OrderJobData {
  orderId: string;
  order: CreateOrderInput;
}
