import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { WebSocket } from 'ws';
import { createOrderSchema, CreateOrderInput } from '../types/order.js';
import { createOrder, getOrder, createStatusUpdate } from '../services/order-service.js';
import { addOrderToQueue, getQueueStats } from '../queue/order-queue.js';
import { wsManager } from '../services/websocket-manager.js';
import { createChildLogger } from '../utils/logger.js';

const logger = createChildLogger('orders-route');

interface OrderParams {
  orderId: string;
}

export const ordersRoutes = async (fastify: FastifyInstance): Promise<void> => {
  fastify.post<{ Body: CreateOrderInput }>(
    '/execute',
    {
      schema: {
        body: {
          type: 'object',
          required: ['inputToken', 'outputToken', 'amount', 'side', 'walletAddress'],
          properties: {
            inputToken: { type: 'string', minLength: 1 },
            outputToken: { type: 'string', minLength: 1 },
            amount: { type: 'number', minimum: 0 },
            side: { type: 'string', enum: ['buy', 'sell'] },
            slippageTolerance: { type: 'number', minimum: 0, maximum: 100, default: 1 },
            walletAddress: { type: 'string', minLength: 1 },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              orderId: { type: 'string' },
              message: { type: 'string' },
            },
          },
          400: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              error: { type: 'string' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: CreateOrderInput }>, reply: FastifyReply) => {
      try {
        const validation = createOrderSchema.safeParse(request.body);

        if (!validation.success) {
          return reply.status(400).send({
            success: false,
            error: validation.error.errors.map((e: { message: string }) => e.message).join(', '),
          });
        }

        const order = await createOrder(validation.data);

        await addOrderToQueue(order.id, validation.data);

        logger.info({ orderId: order.id }, 'Order created and queued');

        return reply.status(200).send({
          success: true,
          orderId: order.id,
          message: 'Order submitted successfully. Connect via WebSocket to receive status updates.',
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        logger.error({ error: errorMessage }, 'Failed to create order');

        return reply.status(500).send({
          success: false,
          error: errorMessage,
        });
      }
    }
  );

  fastify.get<{ Params: OrderParams }>(
    '/:orderId',
    {
      schema: {
        params: {
          type: 'object',
          required: ['orderId'],
          properties: {
            orderId: { type: 'string' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Params: OrderParams }>, reply: FastifyReply) => {
      const { orderId } = request.params;

      const order = await getOrder(orderId);

      if (!order) {
        return reply.status(404).send({
          success: false,
          error: 'Order not found',
        });
      }

      return reply.status(200).send({
        success: true,
        order,
      });
    }
  );

  fastify.get(
    '/queue/stats',
    async (_request: FastifyRequest, reply: FastifyReply) => {
      const stats = await getQueueStats();

      return reply.status(200).send({
        success: true,
        stats,
      });
    }
  );

  fastify.get<{ Params: OrderParams }>(
    '/:orderId/ws',
    { websocket: true },
    (socket: WebSocket, request: FastifyRequest<{ Params: OrderParams }>) => {
      const { orderId } = request.params;

      logger.info({ orderId }, 'WebSocket connection established');

      wsManager.subscribe(orderId, socket);

      getOrder(orderId).then((order) => {
        if (order) {
          const update = createStatusUpdate(orderId, order.status, {
            dexProvider: order.dexProvider,
            quotedPrice: order.quotedPrice,
            executedPrice: order.executedPrice,
            txHash: order.txHash,
            error: order.error,
          });
          socket.send(JSON.stringify(update));
        }
      });

      socket.on('message', (message: Buffer) => {
        try {
          const data = JSON.parse(message.toString());
          logger.debug({ orderId, data }, 'Received WebSocket message');

          if (data.type === 'ping') {
            socket.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
          }
        } catch {
          logger.warn({ orderId }, 'Invalid WebSocket message received');
        }
      });

      socket.on('close', () => {
        logger.info({ orderId }, 'WebSocket connection closed');
      });
    }
  );
};
