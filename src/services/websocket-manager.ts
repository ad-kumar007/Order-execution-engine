import { WebSocket } from 'ws';
import { OrderStatusUpdate } from '../types/order.js';
import { createChildLogger } from '../utils/logger.js';

const logger = createChildLogger('websocket-manager');

type WebSocketClient = WebSocket & { orderId?: string; isAlive?: boolean };

class WebSocketManager {
  private clients: Map<string, Set<WebSocketClient>> = new Map();
  private instanceId = Math.random().toString(36).substring(7);

  subscribe(orderId: string, client: WebSocketClient): void {
    client.orderId = orderId;
    client.isAlive = true;

    if (!this.clients.has(orderId)) {
      this.clients.set(orderId, new Set());
    }

    this.clients.get(orderId)!.add(client);

    client.on('pong', () => {
      client.isAlive = true;
    });

    client.on('close', () => {
      this.unsubscribe(orderId, client);
    });

    client.on('error', (err: Error) => {
      logger.error({ err, orderId }, 'WebSocket client error');
      this.unsubscribe(orderId, client);
    });

    logger.info({ orderId, clientCount: this.clients.get(orderId)!.size, totalOrders: this.clients.size, instanceId: this.instanceId }, 'Client subscribed');
  }

  unsubscribe(orderId: string, client: WebSocketClient): void {
    const orderClients = this.clients.get(orderId);
    if (orderClients) {
      orderClients.delete(client);
      if (orderClients.size === 0) {
        this.clients.delete(orderId);
      }
    }
    logger.debug({ orderId }, 'Client unsubscribed');
  }

  broadcast(orderId: string, update: OrderStatusUpdate): void {
    const orderClients = this.clients.get(orderId);
    logger.info({ orderId, hasClients: !!orderClients, clientCount: orderClients?.size ?? 0, instanceId: this.instanceId }, 'Broadcasting to clients');
    
    if (!orderClients || orderClients.size === 0) {
      logger.info({ orderId, allOrderIds: Array.from(this.clients.keys()) }, 'No clients to broadcast to');
      return;
    }

    const message = JSON.stringify(update);

    orderClients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message, (err?: Error) => {
          if (err) {
            logger.error({ err, orderId }, 'Failed to send message');
          }
        });
      }
    });

    logger.debug({ orderId, clientCount: orderClients.size, status: update.status }, 'Broadcast sent');
  }

  getClientCount(orderId: string): number {
    return this.clients.get(orderId)?.size ?? 0;
  }

  getTotalClientCount(): number {
    let total = 0;
    this.clients.forEach((clients) => {
      total += clients.size;
    });
    return total;
  }

  startHeartbeat(intervalMs = 30000): NodeJS.Timeout {
    return setInterval(() => {
      this.clients.forEach((clients, orderId) => {
        clients.forEach((client) => {
          if (client.isAlive === false) {
            logger.debug({ orderId }, 'Terminating inactive client');
            client.terminate();
            this.unsubscribe(orderId, client);
            return;
          }

          client.isAlive = false;
          client.ping();
        });
      });
    }, intervalMs);
  }

  closeAll(): void {
    this.clients.forEach((clients) => {
      clients.forEach((client) => {
        client.close(1000, 'Server shutting down');
      });
    });
    this.clients.clear();
    logger.info('All WebSocket connections closed');
  }
}

export const wsManager = new WebSocketManager();
