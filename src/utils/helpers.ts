import { v4 as uuidv4 } from 'uuid';

export const generateOrderId = (): string => {
  return `order_${uuidv4().replace(/-/g, '').substring(0, 16)}`;
};

export const generateTxHash = (): string => {
  const chars = '0123456789abcdef';
  let hash = '';
  for (let i = 0; i < 64; i++) {
    hash += chars[Math.floor(Math.random() * chars.length)];
  }
  return hash;
};

export const sleep = (ms: number): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};

export const randomInRange = (min: number, max: number): number => {
  return Math.random() * (max - min) + min;
};

export const randomIntInRange = (min: number, max: number): number => {
  return Math.floor(randomInRange(min, max + 1));
};

export const formatTimestamp = (date: Date = new Date()): string => {
  return date.toISOString();
};

export const calculatePriceWithSlippage = (
  price: number,
  slippageTolerance: number,
  isBuy: boolean
): number => {
  const slippageFactor = slippageTolerance / 100;
  if (isBuy) {
    return price * (1 + slippageFactor);
  }
  return price * (1 - slippageFactor);
};
