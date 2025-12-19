import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { config } from './config/index.js';
import { logger } from './utils/logger.js';
import { testConnection, closePool } from './db/pool.js';
import { closeRedis } from './services/redis.js';
import { closeQueue } from './queue/order-queue.js';
import { createOrderWorker, closeWorker } from './queue/order-worker.js';
import { wsManager } from './services/websocket-manager.js';
import { ordersRoutes } from './routes/orders.js';
import { healthRoutes } from './routes/health.js';
import { Worker } from 'bullmq';

const getDemoHtml = () => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Order Execution Engine - Demo</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); color: #fff; min-height: 100vh; padding: 20px; }
    h1 { text-align: center; margin-bottom: 10px; color: #00d4ff; }
    h2 { color: #00d4ff; margin-bottom: 15px; font-size: 1.2rem; }
    .subtitle { text-align: center; color: #888; margin-bottom: 30px; }
    .container { max-width: 1400px; margin: 0 auto; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .panel { background: rgba(255,255,255,0.05); border-radius: 12px; padding: 20px; border: 1px solid rgba(255,255,255,0.1); }
    .btn { background: linear-gradient(135deg, #00d4ff 0%, #0099cc 100%); color: #000; border: none; padding: 12px 24px; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 1rem; transition: transform 0.2s, box-shadow 0.2s; }
    .btn:hover { transform: translateY(-2px); box-shadow: 0 4px 20px rgba(0,212,255,0.4); }
    .btn-group { display: flex; gap: 10px; margin-bottom: 20px; flex-wrap: wrap; }
    .order-card { background: rgba(0,0,0,0.3); border-radius: 8px; padding: 15px; margin-bottom: 10px; border-left: 4px solid #666; transition: border-color 0.3s; }
    .order-card.pending { border-left-color: #ffd700; }
    .order-card.routing { border-left-color: #ff9800; }
    .order-card.building { border-left-color: #2196f3; }
    .order-card.submitted { border-left-color: #9c27b0; }
    .order-card.confirmed { border-left-color: #4caf50; }
    .order-card.failed { border-left-color: #f44336; }
    .order-header { display: flex; justify-content: space-between; margin-bottom: 10px; }
    .order-id { font-family: monospace; color: #00d4ff; font-size: 0.9rem; }
    .status-badge { padding: 4px 12px; border-radius: 20px; font-size: 0.8rem; font-weight: bold; text-transform: uppercase; }
    .status-badge.pending { background: #ffd700; color: #000; }
    .status-badge.routing { background: #ff9800; color: #000; }
    .status-badge.building { background: #2196f3; color: #fff; }
    .status-badge.submitted { background: #9c27b0; color: #fff; }
    .status-badge.confirmed { background: #4caf50; color: #fff; }
    .status-badge.failed { background: #f44336; color: #fff; }
    .order-details { font-size: 0.85rem; color: #aaa; }
    .order-details span { margin-right: 15px; }
    .timeline { margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.1); }
    .timeline-item { display: flex; align-items: center; gap: 10px; padding: 5px 0; font-size: 0.8rem; color: #888; }
    .timeline-dot { width: 8px; height: 8px; border-radius: 50%; background: #00d4ff; }
    .logs { background: #000; border-radius: 8px; padding: 15px; height: 400px; overflow-y: auto; font-family: 'Consolas', monospace; font-size: 0.75rem; line-height: 1.6; }
    .log-entry { margin-bottom: 5px; }
    .log-entry.info { color: #4caf50; }
    .log-entry.routing { color: #ff9800; }
    .log-entry.dex { color: #00d4ff; }
    .log-entry.error { color: #f44336; }
    .log-entry.ws { color: #9c27b0; }
    .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
    .stat-card { background: rgba(0,0,0,0.3); padding: 15px; border-radius: 8px; text-align: center; }
    .stat-value { font-size: 2rem; font-weight: bold; color: #00d4ff; }
    .stat-label { font-size: 0.8rem; color: #888; }
    .metadata { background: rgba(0,212,255,0.1); padding: 8px 12px; border-radius: 4px; margin-top: 8px; font-size: 0.8rem; }
    .metadata code { color: #00d4ff; }
    #orders-container { max-height: 500px; overflow-y: auto; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Order Execution Engine</h1>
    <p class="subtitle">Production-grade Mock DEX Order Execution with Real-time WebSocket Streaming</p>
    <div class="stats">
      <div class="stat-card"><div class="stat-value" id="stat-total">0</div><div class="stat-label">Total Orders</div></div>
      <div class="stat-card"><div class="stat-value" id="stat-pending">0</div><div class="stat-label">Pending</div></div>
      <div class="stat-card"><div class="stat-value" id="stat-confirmed">0</div><div class="stat-label">Confirmed</div></div>
      <div class="stat-card"><div class="stat-value" id="stat-failed">0</div><div class="stat-label">Failed</div></div>
    </div>
    <div class="btn-group">
      <button class="btn" onclick="submitSingleOrder()">Submit 1 Order</button>
      <button class="btn" onclick="submitMultipleOrders(3)">Submit 3 Orders</button>
      <button class="btn" onclick="submitMultipleOrders(5)">Submit 5 Orders</button>
      <button class="btn" onclick="clearAll()">Clear All</button>
    </div>
    <div class="grid">
      <div class="panel"><h2>Live Orders</h2><div id="orders-container"></div></div>
      <div class="panel"><h2>System Logs</h2><div class="logs" id="logs"></div></div>
    </div>
  </div>
  <script>
    const orders = new Map();
    const websockets = new Map();
    let stats = { total: 0, pending: 0, confirmed: 0, failed: 0 };
    function log(message, type = 'info') {
      const logs = document.getElementById('logs');
      const entry = document.createElement('div');
      entry.className = 'log-entry ' + type;
      entry.textContent = '[' + new Date().toLocaleTimeString() + '] ' + message;
      logs.appendChild(entry);
      logs.scrollTop = logs.scrollHeight;
    }
    function updateStats() {
      document.getElementById('stat-total').textContent = stats.total;
      document.getElementById('stat-pending').textContent = stats.pending;
      document.getElementById('stat-confirmed').textContent = stats.confirmed;
      document.getElementById('stat-failed').textContent = stats.failed;
    }
    function renderOrder(orderId) {
      const order = orders.get(orderId);
      if (!order) return;
      let card = document.getElementById('order-' + orderId);
      if (!card) {
        card = document.createElement('div');
        card.id = 'order-' + orderId;
        card.className = 'order-card';
        document.getElementById('orders-container').prepend(card);
      }
      card.className = 'order-card ' + order.status;
      let metadataHtml = '';
      if (order.metadata) {
        if (order.metadata.dexProvider) metadataHtml += '<div class="metadata">DEX: <code>' + order.metadata.dexProvider + '</code> | Price: <code>$' + (order.metadata.quotedPrice ? order.metadata.quotedPrice.toFixed(4) : 'N/A') + '</code></div>';
        if (order.metadata.txHash) metadataHtml += '<div class="metadata">TX: <code>' + order.metadata.txHash.substring(0, 20) + '...</code> | Executed: <code>$' + (order.metadata.executedPrice ? order.metadata.executedPrice.toFixed(4) : 'N/A') + '</code></div>';
        if (order.metadata.error) metadataHtml += '<div class="metadata" style="background: rgba(244,67,54,0.2);">Error: <code>' + order.metadata.error + '</code></div>';
      }
      const timelineHtml = order.timeline.map(function(t) { return '<div class="timeline-item"><div class="timeline-dot"></div><span>' + t.status + '</span><span style="color: #666">' + new Date(t.timestamp).toLocaleTimeString() + '</span></div>'; }).join('');
      card.innerHTML = '<div class="order-header"><span class="order-id">' + orderId + '</span><span class="status-badge ' + order.status + '">' + order.status + '</span></div><div class="order-details"><span>' + order.inputToken + ' -> ' + order.outputToken + '</span><span>Amount: ' + order.amount + '</span><span>Slippage: ' + order.slippageTolerance + '%</span></div>' + metadataHtml + '<div class="timeline">' + timelineHtml + '</div>';
    }
    const pollingIntervals = new Map();
    function startPolling(orderId) {
      const interval = setInterval(async function() {
        try {
          const response = await fetch('/api/orders/' + orderId);
          const result = await response.json();
          if (result.success && result.order) {
            const order = orders.get(orderId);
            if (order && order.status !== result.order.status) {
              const oldStatus = order.status;
              order.status = result.order.status;
              order.metadata = { dexProvider: result.order.dexProvider, quotedPrice: result.order.quotedPrice, executedPrice: result.order.executedPrice, txHash: result.order.txHash, error: result.order.error };
              order.timeline.push({ status: result.order.status, timestamp: new Date().toISOString() });
              if (oldStatus !== 'confirmed' && oldStatus !== 'failed') stats.pending--;
              if (result.order.status === 'confirmed') stats.confirmed++;
              if (result.order.status === 'failed') stats.failed++;
              updateStats();
              renderOrder(orderId);
              if (result.order.status === 'routing') log('[' + orderId.substring(0,12) + '] Routing...', 'routing');
              else if (result.order.status === 'building') log('[' + orderId.substring(0,12) + '] DEX: ' + (result.order.dexProvider || '').toUpperCase() + ' @ $' + (result.order.quotedPrice ? result.order.quotedPrice.toFixed(4) : 'N/A'), 'dex');
              else if (result.order.status === 'confirmed') log('[' + orderId.substring(0,12) + '] CONFIRMED - TX: ' + (result.order.txHash ? result.order.txHash.substring(0, 16) : '') + '...', 'info');
              else if (result.order.status === 'failed') log('[' + orderId.substring(0,12) + '] FAILED', 'error');
              if (result.order.status === 'confirmed' || result.order.status === 'failed') {
                clearInterval(interval);
                pollingIntervals.delete(orderId);
              }
            }
          }
        } catch (e) {}
      }, 500);
      pollingIntervals.set(orderId, interval);
    }
    function connectWebSocket(orderId, orderData) {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(protocol + '//' + window.location.host + '/api/orders/' + orderId + '/ws');
      websockets.set(orderId, ws);
      ws.onopen = function() { log('WebSocket connected for ' + orderId, 'ws'); };
      ws.onmessage = function(event) {
        const data = JSON.parse(event.data);
        if (data.type === 'status_update') {
          const order = orders.get(orderId);
          if (order) {
            const oldStatus = order.status;
            order.status = data.status;
            order.metadata = Object.assign({}, order.metadata, data.metadata);
            order.timeline.push({ status: data.status, timestamp: data.timestamp });
            if (oldStatus !== 'confirmed' && oldStatus !== 'failed') stats.pending--;
            if (data.status === 'confirmed') stats.confirmed++;
            if (data.status === 'failed') stats.failed++;
            updateStats();
            renderOrder(orderId);
            if (data.status === 'routing') log('[' + orderId.substring(0,12) + '] Routing - fetching quotes...', 'routing');
            else if (data.status === 'building') log('[' + orderId.substring(0,12) + '] DEX: ' + (data.metadata.dexProvider || '').toUpperCase() + ' @ $' + (data.metadata.quotedPrice ? data.metadata.quotedPrice.toFixed(4) : 'N/A'), 'dex');
            else if (data.status === 'confirmed') log('[' + orderId.substring(0,12) + '] CONFIRMED - TX: ' + (data.metadata.txHash ? data.metadata.txHash.substring(0, 16) : '') + '...', 'info');
            else if (data.status === 'failed') log('[' + orderId.substring(0,12) + '] FAILED - ' + (data.metadata.error || 'Unknown'), 'error');
            else log('[' + orderId.substring(0,12) + '] Status: ' + data.status, 'info');
          }
        }
      };
      ws.onclose = function() { log('WebSocket closed for ' + orderId, 'ws'); websockets.delete(orderId); };
    }
    async function submitOrder(inputToken, outputToken, amount, slippage) {
      const orderData = { inputToken: inputToken, outputToken: outputToken, amount: amount, side: 'sell', slippageTolerance: slippage, walletAddress: 'demo-wallet-' + Date.now() };
      try {
        log('Submitting order: ' + amount + ' ' + inputToken + ' -> ' + outputToken, 'info');
        const response = await fetch('/api/orders/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(orderData) });
        const result = await response.json();
        if (result.success) {
          const orderId = result.orderId;
          orders.set(orderId, { inputToken: inputToken, outputToken: outputToken, amount: amount, slippageTolerance: slippage, status: 'pending', timeline: [{ status: 'pending', timestamp: new Date().toISOString() }], metadata: {} });
          stats.total++; stats.pending++; updateStats();
          renderOrder(orderId);
          connectWebSocket(orderId, orderData);
          startPolling(orderId);
          log('Order created: ' + orderId, 'info');
          return orderId;
        } else { log('Failed to create order: ' + result.error, 'error'); }
      } catch (error) { log('Error: ' + error.message, 'error'); }
    }
    async function submitSingleOrder() { await submitOrder('SOL', 'USDC', 10, 1); }
    async function submitMultipleOrders(count) {
      log('Submitting ' + count + ' orders simultaneously...', 'info');
      const configs = [{ i: 'SOL', o: 'USDC', a: 10, s: 1 }, { i: 'SOL', o: 'USDC', a: 25, s: 1.5 }, { i: 'USDC', o: 'RAY', a: 100, s: 2 }, { i: 'SOL', o: 'USDC', a: 50, s: 1 }, { i: 'USDC', o: 'SOL', a: 200, s: 1.5 }];
      const promises = configs.slice(0, count).map(function(c) { return submitOrder(c.i, c.o, c.a, c.s); });
      await Promise.all(promises);
      log('All ' + count + ' orders submitted!', 'info');
    }
    function clearAll() {
      websockets.forEach(function(ws) { ws.close(); });
      websockets.clear(); orders.clear();
      document.getElementById('orders-container').innerHTML = '';
      document.getElementById('logs').innerHTML = '';
      stats = { total: 0, pending: 0, confirmed: 0, failed: 0 }; updateStats();
      log('Cleared all orders', 'info');
    }
    log('Order Execution Engine Demo Ready', 'info');
    log('Click "Submit 5 Orders" to see concurrent processing!', 'info');
  </script>
</body>
</html>`;

const fastify = Fastify({
  logger: {
    level: config.logging.level,
    transport: config.server.isDev
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
          },
        }
      : undefined,
  },
});

let worker: Worker | null = null;
let heartbeatInterval: NodeJS.Timeout | null = null;

const setupPlugins = async (): Promise<void> => {
  await fastify.register(cors, {
    origin: true,
    credentials: true,
  });

  await fastify.register(websocket, {
    options: {
      maxPayload: 1048576,
    },
  });
};

const setupRoutes = async (): Promise<void> => {
  // Root route - API info
  fastify.get('/', async () => ({
    name: 'Order Execution Engine',
    version: '1.0.0',
    description: 'Production-grade mock order execution engine with DEX routing',
    endpoints: {
      health: 'GET /health',
      healthDetailed: 'GET /health/detailed',
      ready: 'GET /ready',
      executeOrder: 'POST /api/orders/execute',
      getOrder: 'GET /api/orders/:orderId',
      orderWebSocket: 'GET /api/orders/:orderId/ws',
      queueStats: 'GET /api/orders/queue/stats',
      demo: 'GET /demo',
    },
    documentation: 'https://github.com/your-repo/order-execution-engine#readme',
  }));

  // Demo page
  fastify.get('/demo', async (_request, reply) => {
    reply.type('text/html');
    return getDemoHtml();
  });

  await fastify.register(healthRoutes);
  await fastify.register(ordersRoutes, { prefix: '/api/orders' });
};

const gracefulShutdown = async (signal: string): Promise<void> => {
  logger.info({ signal }, 'Received shutdown signal');

  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
  }

  wsManager.closeAll();

  if (worker) {
    await closeWorker(worker);
  }

  await closeQueue();
  await closeRedis();
  await closePool();

  await fastify.close();

  logger.info('Server shut down gracefully');
  process.exit(0);
};

const start = async (): Promise<void> => {
  try {
    logger.info('Starting Order Execution Engine...');

    const dbConnected = await testConnection();
    if (!dbConnected) {
      throw new Error('Failed to connect to database');
    }

    await setupPlugins();
    await setupRoutes();

    worker = createOrderWorker();

    heartbeatInterval = wsManager.startHeartbeat(30000);

    await fastify.listen({
      port: config.server.port,
      host: config.server.host,
    });

    logger.info(
      {
        port: config.server.port,
        host: config.server.host,
        env: config.server.nodeEnv,
      },
      'Order Execution Engine started'
    );

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
};

start();
