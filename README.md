# Order Execution Engine

A production-grade mock Order Execution Engine built with Node.js + TypeScript, featuring DEX routing, WebSocket streaming, and queue-based concurrent processing.

## 🚀 Live Demo

- **Production URL:** https://order-execution-engine-epo5.onrender.com
- **Demo Page:** https://order-execution-engine-epo5.onrender.com/demo
- **Health Check:** https://order-execution-engine-epo5.onrender.com/health

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Order Execution Engine                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────────────────────┐ │
│  │   Fastify    │────▶│   BullMQ     │────▶│      Order Worker            │ │
│  │   HTTP API   │     │   Queue      │     │  (Concurrent Processing)     │ │
│  └──────────────┘     └──────────────┘     └──────────────────────────────┘ │
│         │                    │                          │                    │
│         │                    │                          ▼                    │
│         │                    │              ┌──────────────────────────────┐ │
│         │                    │              │      Mock DEX Router         │ │
│         │                    │              │  ┌─────────┐  ┌──────────┐   │ │
│         │                    │              │  │ Raydium │  │ Meteora  │   │ │
│         │                    │              │  └─────────┘  └──────────┘   │ │
│         │                    │              └──────────────────────────────┘ │
│         │                    │                          │                    │
│         ▼                    │                          ▼                    │
│  ┌──────────────┐            │              ┌──────────────────────────────┐ │
│  │  WebSocket   │◀───────────┴──────────────│     Swap Executor            │ │
│  │  Manager     │                           │  (Mock Blockchain Tx)        │ │
│  └──────────────┘                           └──────────────────────────────┘ │
│         │                                                                    │
│         ▼                                                                    │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────────────────────┐ │
│  │   Clients    │     │  PostgreSQL  │     │          Redis               │ │
│  │ (Real-time)  │     │  (History)   │     │  (Active Orders + Queue)     │ │
│  └──────────────┘     └──────────────┘     └──────────────────────────────┘ │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Execution Flow

```
1. Client POST /api/orders/execute
         │
         ▼
2. Validate Request (Zod Schema)
         │
         ▼
3. Create Order (PostgreSQL) ──────▶ Status: PENDING
         │
         ▼
4. Enqueue Job (BullMQ)
         │
         ▼
5. Return { orderId } to Client
         │
         ▼
6. Client connects WebSocket (/api/orders/:orderId/ws)
         │
         ▼
7. Worker picks up job
         │
         ▼
8. DEX Routing ──────────────────────▶ Status: ROUTING
   ├── Fetch Raydium Quote (200ms delay, 2-5% variance)
   ├── Fetch Meteora Quote (200ms delay, 2-5% variance)
   └── Select Best Price
         │
         ▼
9. Build Transaction ────────────────▶ Status: BUILDING
         │
         ▼
10. Submit Transaction ──────────────▶ Status: SUBMITTED
         │
         ▼
11. Execute Swap (2-3s delay)
         │
    ┌────┴────┐
    ▼         ▼
SUCCESS    FAILURE
    │         │
    ▼         ▼
CONFIRMED  FAILED
(txHash)   (error)
```

## Design Decisions

### Why Market Orders Only?

Market orders were chosen as the primary implementation for several reasons:

1. **Immediate Execution**: Market orders execute immediately at the best available price, making them ideal for demonstrating real-time status updates and WebSocket streaming.

2. **Simpler State Machine**: Market orders have a straightforward lifecycle (pending → routing → building → submitted → confirmed/failed), making the architecture cleaner and easier to understand.

3. **DEX Routing Focus**: Market orders allow us to showcase the DEX routing logic (comparing Raydium vs Meteora) without the complexity of order book management.

4. **Queue-Friendly**: Market orders are naturally suited for queue-based processing since they don't require persistent monitoring.

### How Limit & Sniper Orders Can Reuse This Engine

The architecture is designed to be extensible:

**Limit Orders:**
- Add a `PriceMonitor` service that polls DEX prices
- Store limit orders in a separate table with target price
- When price conditions are met, convert to market order and enqueue
- Reuse the same `OrderWorker`, `DexRouter`, and `SwapExecutor`

**Sniper Orders:**
- Add a `TokenMonitor` service that watches for new token listings
- Store sniper configurations (token address, amount, slippage)
- On detection, immediately create and enqueue market order
- Reuse the same execution pipeline

```typescript
// Example extension for limit orders
interface LimitOrder extends Order {
  targetPrice: number;
  expiresAt: Date;
}

class PriceMonitor {
  async checkLimitOrders() {
    const pendingLimits = await getLimitOrders();
    for (const order of pendingLimits) {
      const currentPrice = await dexRouter.getPrice(order.pair);
      if (this.priceConditionMet(order, currentPrice)) {
        await addOrderToQueue(order.id, order);
      }
    }
  }
}
```

## Tech Stack

| Component | Technology |
|-----------|------------|
| Runtime | Node.js 18+ |
| Language | TypeScript 5.x |
| HTTP Server | Fastify 4.x |
| WebSocket | @fastify/websocket |
| Queue | BullMQ 5.x |
| Database | PostgreSQL 15+ |
| Cache/Queue Backend | Redis 7+ |
| Validation | Zod |
| Testing | Vitest |
| Logging | Pino |

## Project Structure

```
order-execution-engine/
├── src/
│   ├── config/           # Environment configuration
│   │   └── index.ts
│   ├── db/               # Database layer
│   │   ├── pool.ts       # PostgreSQL connection pool
│   │   ├── schema.sql    # Database schema
│   │   └── migrate.ts    # Migration script
│   ├── queue/            # BullMQ queue & worker
│   │   ├── order-queue.ts
│   │   └── order-worker.ts
│   ├── routes/           # API routes
│   │   ├── orders.ts     # Order endpoints
│   │   └── health.ts     # Health checks
│   ├── services/         # Business logic
│   │   ├── dex-router.ts      # Mock DEX routing
│   │   ├── swap-executor.ts   # Mock swap execution
│   │   ├── order-service.ts   # Order CRUD
│   │   ├── redis.ts           # Redis client
│   │   └── websocket-manager.ts
│   ├── tests/            # Test files
│   ├── types/            # TypeScript types
│   │   └── order.ts
│   ├── utils/            # Utilities
│   │   ├── helpers.ts
│   │   └── logger.ts
│   └── index.ts          # Application entry
├── docker-compose.yml
├── Dockerfile
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## Setup & Installation

### Prerequisites

- Node.js 18+
- PostgreSQL 15+
- Redis 7+
- npm or yarn

### Local Development

1. **Clone and install dependencies:**
```bash
cd order-execution-engine
npm install
```

2. **Set up environment variables:**
```bash
cp .env.example .env
# Edit .env with your configuration
```

3. **Start PostgreSQL and Redis:**
```bash
# Using Docker
docker-compose up -d postgres redis

# Or use local installations
```

4. **Run database migrations:**
```bash
npm run db:migrate
```

5. **Start the development server:**
```bash
npm run dev
```

### Using Docker Compose

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f app

# Stop all services
docker-compose down
```

## API Reference

### Create Order

```http
POST /api/orders/execute
Content-Type: application/json

{
  "inputToken": "SOL",
  "outputToken": "USDC",
  "amount": 10,
  "side": "sell",
  "slippageTolerance": 1,
  "walletAddress": "your-wallet-address"
}
```

**Response:**
```json
{
  "success": true,
  "orderId": "order_abc123def456",
  "message": "Order submitted successfully. Connect via WebSocket to receive status updates."
}
```

### Get Order Status

```http
GET /api/orders/:orderId
```

### WebSocket Connection

```javascript
const ws = new WebSocket('ws://localhost:3000/api/orders/order_abc123/ws');

ws.onmessage = (event) => {
  const update = JSON.parse(event.data);
  console.log('Status:', update.status);
  // { orderId, status, timestamp, metadata }
};
```

### Health Checks

```http
GET /health          # Basic health
GET /health/detailed # Detailed with service status
GET /ready           # Readiness probe
```

### Queue Stats

```http
GET /api/orders/queue/stats
```

## WebSocket Events

| Status | Description | Metadata |
|--------|-------------|----------|
| `pending` | Order created, waiting in queue | - |
| `routing` | Fetching quotes from DEXes | `attempt` |
| `building` | Best route selected, building tx | `dexProvider`, `quotedPrice` |
| `submitted` | Transaction submitted | - |
| `confirmed` | Transaction confirmed | `txHash`, `executedPrice` |
| `failed` | Execution failed | `error` |

## Queue Configuration

- **Concurrency**: 10 concurrent jobs
- **Rate Limit**: 100 orders/minute
- **Retry Policy**: 
  - Max 3 attempts
  - Exponential backoff (1s, 2s, 4s)
- **Job Retention**:
  - Completed: 1000 jobs or 24 hours
  - Failed: 5000 jobs or 7 days

## Testing

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

### Test Coverage

- DEX routing logic (quote fetching, best price selection)
- Swap execution (success/failure scenarios)
- Queue retry behavior
- WebSocket lifecycle events
- Order validation
- Helper functions

## Deployment

### Railway

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login and deploy
railway login
railway init
railway up
```

### Render

1. Connect your GitHub repository
2. Set environment variables
3. Deploy with Docker

### Fly.io

```bash
# Install flyctl
curl -L https://fly.io/install.sh | sh

# Deploy
fly launch
fly deploy
```

### Environment Variables for Production

```env
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://...
REDIS_HOST=redis-host
REDIS_PORT=6379
REDIS_PASSWORD=your-password
QUEUE_CONCURRENCY=10
LOG_LEVEL=info
```

## Mock Implementation Details

### DEX Router

- Simulates network delay: 150-250ms
- Price variance: ±5% from base price
- Realistic fee structure:
  - Raydium: 0.25% base fee
  - Meteora: 0.30% base fee
- Price impact calculation based on order size

### Swap Executor

- Execution delay: 2-3 seconds
- 5% random failure rate (simulating network issues)
- Slippage validation
- Mock transaction hash generation

## License

MIT
