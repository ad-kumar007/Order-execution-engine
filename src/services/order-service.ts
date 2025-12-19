import { pool } from '../db/pool.js';
import { setActiveOrder, getActiveOrder, deleteActiveOrder } from './redis.js';
import { Order, OrderStatus, CreateOrderInput, OrderStatusUpdate, DexProvider } from '../types/order.js';
import { createChildLogger } from '../utils/logger.js';
import { generateOrderId, formatTimestamp } from '../utils/helpers.js';

const logger = createChildLogger('order-service');

export const createOrder = async (input: CreateOrderInput): Promise<Order> => {
  const orderId = generateOrderId();
  const now = new Date();

  const query = `
    INSERT INTO orders (id, input_token, output_token, amount, side, slippage_tolerance, wallet_address, status, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *
  `;

  const values = [
    orderId,
    input.inputToken,
    input.outputToken,
    input.amount,
    input.side,
    input.slippageTolerance,
    input.walletAddress,
    OrderStatus.PENDING,
    now,
    now,
  ];

  const result = await pool.query(query, values);
  const row = result.rows[0];

  const order: Order = {
    id: row.id,
    inputToken: row.input_token,
    outputToken: row.output_token,
    amount: parseFloat(row.amount),
    side: row.side,
    slippageTolerance: parseFloat(row.slippage_tolerance),
    walletAddress: row.wallet_address,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  await setActiveOrder(orderId, order);

  logger.info({ orderId, input }, 'Order created');
  return order;
};

export const getOrder = async (orderId: string): Promise<Order | null> => {
  const cached = await getActiveOrder<Order>(orderId);
  if (cached) {
    return cached;
  }

  const query = `SELECT * FROM orders WHERE id = $1`;
  const result = await pool.query(query, [orderId]);

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    id: row.id,
    inputToken: row.input_token,
    outputToken: row.output_token,
    amount: parseFloat(row.amount),
    side: row.side,
    slippageTolerance: parseFloat(row.slippage_tolerance),
    walletAddress: row.wallet_address,
    status: row.status,
    dexProvider: row.dex_provider,
    quotedPrice: row.quoted_price ? parseFloat(row.quoted_price) : undefined,
    executedPrice: row.executed_price ? parseFloat(row.executed_price) : undefined,
    txHash: row.tx_hash,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

interface UpdateOrderParams {
  status: OrderStatus;
  dexProvider?: DexProvider;
  quotedPrice?: number;
  executedPrice?: number;
  txHash?: string;
  error?: string;
}

export const updateOrder = async (orderId: string, params: UpdateOrderParams): Promise<Order | null> => {
  const setClauses: string[] = ['status = $2', 'updated_at = CURRENT_TIMESTAMP'];
  const values: (string | number | undefined)[] = [orderId, params.status];
  let paramIndex = 3;

  if (params.dexProvider !== undefined) {
    setClauses.push(`dex_provider = $${paramIndex}`);
    values.push(params.dexProvider);
    paramIndex++;
  }

  if (params.quotedPrice !== undefined) {
    setClauses.push(`quoted_price = $${paramIndex}`);
    values.push(params.quotedPrice);
    paramIndex++;
  }

  if (params.executedPrice !== undefined) {
    setClauses.push(`executed_price = $${paramIndex}`);
    values.push(params.executedPrice);
    paramIndex++;
  }

  if (params.txHash !== undefined) {
    setClauses.push(`tx_hash = $${paramIndex}`);
    values.push(params.txHash);
    paramIndex++;
  }

  if (params.error !== undefined) {
    setClauses.push(`error = $${paramIndex}`);
    values.push(params.error);
    paramIndex++;
  }

  const query = `
    UPDATE orders
    SET ${setClauses.join(', ')}
    WHERE id = $1
    RETURNING *
  `;

  const result = await pool.query(query, values);

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  const order: Order = {
    id: row.id,
    inputToken: row.input_token,
    outputToken: row.output_token,
    amount: parseFloat(row.amount),
    side: row.side,
    slippageTolerance: parseFloat(row.slippage_tolerance),
    walletAddress: row.wallet_address,
    status: row.status,
    dexProvider: row.dex_provider,
    quotedPrice: row.quoted_price ? parseFloat(row.quoted_price) : undefined,
    executedPrice: row.executed_price ? parseFloat(row.executed_price) : undefined,
    txHash: row.tx_hash,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (params.status === OrderStatus.CONFIRMED || params.status === OrderStatus.FAILED) {
    await deleteActiveOrder(orderId);
  } else {
    await setActiveOrder(orderId, order);
  }

  await recordStatusHistory(orderId, params.status, {
    dexProvider: params.dexProvider,
    quotedPrice: params.quotedPrice,
    executedPrice: params.executedPrice,
    txHash: params.txHash,
    error: params.error,
  });

  logger.info({ orderId, status: params.status }, 'Order updated');
  return order;
};

const recordStatusHistory = async (
  orderId: string,
  status: OrderStatus,
  metadata: object
): Promise<void> => {
  const query = `
    INSERT INTO order_status_history (order_id, status, metadata)
    VALUES ($1, $2, $3)
  `;
  await pool.query(query, [orderId, status, JSON.stringify(metadata)]);
};

export const createStatusUpdate = (
  orderId: string,
  status: OrderStatus,
  metadata?: OrderStatusUpdate['metadata']
): OrderStatusUpdate => {
  return {
    orderId,
    status,
    timestamp: formatTimestamp(),
    metadata,
  };
};

export const getOrderHistory = async (walletAddress: string, limit = 50): Promise<Order[]> => {
  const query = `
    SELECT * FROM orders
    WHERE wallet_address = $1
    ORDER BY created_at DESC
    LIMIT $2
  `;

  const result = await pool.query(query, [walletAddress, limit]);

  return result.rows.map((row) => ({
    id: row.id as string,
    inputToken: row.input_token as string,
    outputToken: row.output_token as string,
    amount: parseFloat(String(row.amount)),
    side: row.side as Order['side'],
    slippageTolerance: parseFloat(String(row.slippage_tolerance)),
    walletAddress: row.wallet_address as string,
    status: row.status as OrderStatus,
    dexProvider: row.dex_provider as DexProvider | undefined,
    quotedPrice: row.quoted_price ? parseFloat(String(row.quoted_price)) : undefined,
    executedPrice: row.executed_price ? parseFloat(row.executed_price) : undefined,
    txHash: row.tx_hash,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
};
