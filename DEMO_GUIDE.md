# Demo Guide - Order Execution Engine

## Quick Start for Video Recording

### Step 1: Start the System
```bash
cd order-execution-engine
docker-compose up -d
```

### Step 2: Open 3 Terminal Windows

**Terminal 1 - Docker Logs (Shows DEX routing & queue processing)**
```bash
docker-compose logs -f app
```

**Terminal 2 - Demo Script (Submits orders)**
```powershell
.\demo\demo-script.ps1
```

**Terminal 3 - Open Demo UI**
```bash
start demo/demo.html
```
Or just double-click `demo/demo.html` to open in browser.

---

## Video Recording Script (1-2 min)

### Scene 1: Introduction (10 sec)
- Show the architecture diagram from README
- "This is a production-grade Order Execution Engine with mock DEX routing"

### Scene 2: System Overview (15 sec)
- Show `docker-compose ps` - 3 services running
- Show root endpoint `http://localhost:3000` - API info

### Scene 3: Submit 5 Orders Simultaneously (30 sec)
1. Open `demo/demo.html` in browser
2. Click **"Submit 5 Orders"** button
3. Watch orders appear with **pending** status
4. See status updates flow: `pending → routing → building → submitted → confirmed`

### Scene 4: DEX Routing Decisions (20 sec)
- Show Docker logs in terminal
- Point out:
  - "Fetching quotes from Raydium & Meteora"
  - "Best quote selected: raydium/meteora"
  - Price comparison between DEXes

### Scene 5: Queue Processing (15 sec)
- Show multiple orders processing concurrently
- Point out the 10 concurrent worker limit
- Show completed/failed counts

### Scene 6: Final Results (10 sec)
- Show all orders confirmed with txHash
- Show queue stats endpoint

---

## Key Points to Highlight

### 1. DEX Routing Logic
```
[LOG] Starting DEX routing for SOL → USDC
[LOG] Raydium quote: 979.23 USDC @ $98.21
[LOG] Meteora quote: 971.26 USDC @ $97.43
[LOG] Selected: RAYDIUM (0.81% better price)
```

### 2. Order Lifecycle
```
pending → routing → building → submitted → confirmed
   ↓         ↓          ↓          ↓           ↓
Created   Fetching   DEX       TX sent    TX confirmed
          quotes    selected              with txHash
```

### 3. Queue Features
- 10 concurrent jobs
- 100 orders/min rate limit
- 3 retries with exponential backoff
- Failed orders marked with error

### 4. WebSocket Events
Each status change broadcasts to connected clients with:
- `orderId`
- `status`
- `timestamp`
- `metadata` (dexProvider, quotedPrice, txHash, etc.)

---

## API Endpoints to Demo

```bash
# Health check
curl http://localhost:3000/health

# Submit order
curl -X POST http://localhost:3000/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{"inputToken":"SOL","outputToken":"USDC","amount":10,"side":"sell","slippageTolerance":1,"walletAddress":"demo"}'

# Get order status
curl http://localhost:3000/api/orders/{orderId}

# Queue stats
curl http://localhost:3000/api/orders/queue/stats
```

---

## Troubleshooting

**Docker not running?**
```bash
Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
# Wait 30 seconds, then:
docker-compose up -d
```

**Port 3000 in use?**
```bash
docker-compose down
docker-compose up -d
```

**Clear old data?**
```bash
docker-compose down -v
docker-compose up -d
```
