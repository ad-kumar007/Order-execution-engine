# Order Execution Engine - Demo Script
# Run this in PowerShell to demonstrate the system

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Order Execution Engine - Demo" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$baseUrl = "http://localhost:3000"

# Function to submit order
function Submit-Order {
    param (
        [string]$InputToken,
        [string]$OutputToken,
        [int]$Amount,
        [double]$Slippage
    )
    
    $body = @{
        inputToken = $InputToken
        outputToken = $OutputToken
        amount = $Amount
        side = "sell"
        slippageTolerance = $Slippage
        walletAddress = "demo-wallet-$(Get-Random)"
    } | ConvertTo-Json

    $response = Invoke-RestMethod -Uri "$baseUrl/api/orders/execute" -Method POST -ContentType "application/json" -Body $body
    return $response.orderId
}

# Function to get order status
function Get-OrderStatus {
    param ([string]$OrderId)
    $response = Invoke-RestMethod -Uri "$baseUrl/api/orders/$OrderId"
    return $response.order
}

Write-Host "1. Checking API Health..." -ForegroundColor Yellow
$health = Invoke-RestMethod -Uri "$baseUrl/health"
Write-Host "   Status: $($health.status)" -ForegroundColor Green
Write-Host ""

Write-Host "2. Submitting 5 Orders Simultaneously..." -ForegroundColor Yellow
Write-Host ""

$orders = @()

# Submit 5 orders in parallel
$jobs = @()
$orderConfigs = @(
    @{ Input = "SOL"; Output = "USDC"; Amount = 10; Slippage = 1 },
    @{ Input = "SOL"; Output = "USDC"; Amount = 25; Slippage = 1.5 },
    @{ Input = "USDC"; Output = "RAY"; Amount = 100; Slippage = 2 },
    @{ Input = "SOL"; Output = "USDC"; Amount = 50; Slippage = 1 },
    @{ Input = "USDC"; Output = "SOL"; Amount = 200; Slippage = 1.5 }
)

foreach ($config in $orderConfigs) {
    $orderId = Submit-Order -InputToken $config.Input -OutputToken $config.Output -Amount $config.Amount -Slippage $config.Slippage
    $orders += $orderId
    Write-Host "   Submitted: $orderId ($($config.Amount) $($config.Input) -> $($config.Output))" -ForegroundColor Cyan
}

Write-Host ""
Write-Host "3. Waiting for orders to process (watch Docker logs)..." -ForegroundColor Yellow
Write-Host "   Run: docker-compose logs -f app" -ForegroundColor DarkGray
Write-Host ""

Start-Sleep -Seconds 5

Write-Host "4. Checking Final Order Statuses..." -ForegroundColor Yellow
Write-Host ""

foreach ($orderId in $orders) {
    $order = Get-OrderStatus -OrderId $orderId
    $statusColor = switch ($order.status) {
        "confirmed" { "Green" }
        "failed" { "Red" }
        default { "Yellow" }
    }
    
    Write-Host "   $orderId" -ForegroundColor Cyan -NoNewline
    Write-Host " | Status: " -NoNewline
    Write-Host "$($order.status)" -ForegroundColor $statusColor -NoNewline
    
    if ($order.dexProvider) {
        Write-Host " | DEX: $($order.dexProvider)" -NoNewline -ForegroundColor Magenta
    }
    if ($order.txHash) {
        Write-Host " | TX: $($order.txHash.Substring(0,16))..." -ForegroundColor DarkGray
    } else {
        Write-Host ""
    }
}

Write-Host ""
Write-Host "5. Queue Statistics..." -ForegroundColor Yellow
$stats = Invoke-RestMethod -Uri "$baseUrl/api/orders/queue/stats"
Write-Host "   Waiting: $($stats.waiting) | Active: $($stats.active) | Completed: $($stats.completed) | Failed: $($stats.failed)" -ForegroundColor Green

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Demo Complete!" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
