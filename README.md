# gmx-trader

A command-line trading tool for [GMX V2](https://app.gmx.io) on Arbitrum. Check balances, view positions and markets, and place trades directly from your terminal.

## Features

- Check wallet balances (ETH, WETH, USDC, USDC.e)
- List open positions with PnL, leverage, entry/mark/liquidation prices
- Open long or short positions — market or limit orders
- Add take-profit and stop-loss to existing positions via separate commands
- Close positions fully or partially
- View all pending orders and cancel them
- Browse a full market overview (OI, pool sizes, price)

## Setup

**1. Clone and install dependencies**

```bash
git clone <repo>
cd gmx-trader
npm install
```

**2. Configure your wallet**

```bash
cp .env.example .env
```

Edit `.env` and set your private key:

```env
PRIVATE_KEY=0xYOUR_PRIVATE_KEY_HERE
```

> **RPC URL (strongly recommended):** The default public Arbitrum RPC is aggressively rate-limited and will fail on write operations. Set `RPC_URL` in `.env` to a private endpoint. Free options: [Alchemy](https://alchemy.com), [Infura](https://infura.io), [Ankr](https://ankr.com), [BlastAPI](https://blastapi.io).
>
> ```env
> RPC_URL=https://arb-mainnet.g.alchemy.com/v2/YOUR_KEY
> ```
>
> Read-only commands (`balance`, `positions`, `orders`, `markets`) use the GMX REST API and do not need an RPC at all.

## Commands

### `npm run balance`

Show wallet balances and total portfolio value.

```
Wallet Balance
Address: 0xE66db3...

  ETH             0.003886 ETH
  WETH            0 WETH
  USDC            18.76 USDC
  USDC.e          0 USDC.e

  ETH Price       $2351.32
  ETH+WETH Value  $9.14
  Total USDC      $18.76

  Total Value     $27.90
```

---

### `npm run positions`

List all open positions with size, collateral, leverage, entry/mark prices, and PnL.

```
Open Positions
Market   Side  Size   Collateral  Leverage  Entry     Mark      Liq. Price  PnL    PnL %
----------------------------------------------------------------------------------------
ETH/USD  LONG  $3.99  $1.99       2.0x      $2339.78  $2350.58  $1757.01    $0.01  0.83%
```

---

### `npm run markets`

Market overview — all perpetual markets sorted by open interest, with OI balance (skewed >65% highlighted), pool sizes, and current prices.

```
GMX Markets Overview (Arbitrum)
Market   Price      Long OI    Short OI   Total OI   OI Ratio (L/S)  Long Pool  Short Pool
-------------------------------------------------------------------------------------------
BTC/USD  $78045.38  $19775865  $18420420  $38196286  52/48           $30192512  $28470440
ETH/USD  $2350.71   $9493759   $9014479   $18508239  51/49           $32505135  $32463271
...
```

OI ratio is colored: **green** = balanced, **yellow** = longs dominant (>65%), **cyan** = shorts dominant (>65%).

---

### `npm run orders`

List all pending orders (limit increases, take-profits, stop-losses).

```
Pending Orders
Order Key   Type        Market   Side  Size    Trigger Price
------------------------------------------------------------
0x1a2b3c...  Take Profit  ETH/USD  LONG  $10.00  $2600.00
```

---

### `npm run long`

Open a long position.

```bash
# Market order — pay 100 USDC collateral, 5x leverage
npm run long -- --market ETH --pay 100 --leverage 5

# Limit order — triggers when ETH hits $2200
npm run long -- --market ETH --pay 100 --leverage 5 --limit 2200

# Specify position size instead of collateral
npm run long -- --market BTC --size 500 --leverage 3

# Custom slippage (default: 1%)
npm run long -- --market ETH --pay 100 --leverage 5 --slippage 2
```

| Flag | Short | Required | Description |
|------|-------|----------|-------------|
| `--market` | `-m` | Yes | Index token symbol: `ETH`, `BTC`, `SOL`, etc. |
| `--pay` | `-p` | One of | Collateral amount in USDC |
| `--size` | `-s` | One of | Position size in USD |
| `--leverage` | `-l` | Yes | Leverage multiplier (e.g. `5` for 5x, max 100) |
| `--limit` | | No | Limit entry price in USD — omit for market order |
| `--slippage` | | No | Slippage tolerance in % (default: `1`) |

---

### `npm run short`

Open a short position. Same flags as `long`.

```bash
# Market short on ETH, 100 USDC, 3x leverage
npm run short -- --market ETH --pay 100 --leverage 3

# Limit short — triggers when BTC hits $85000
npm run short -- --market BTC --pay 200 --leverage 5 --limit 85000
```

---

### `npm run close`

Close an open position, fully or partially.

```bash
# Close entire ETH long
npm run close -- --market ETH --side long

# Close 50% of ETH short
npm run close -- --market ETH --side short --percent 50

# Custom slippage (default: 3% — higher is safer for decrease orders)
npm run close -- --market BTC --side long --slippage 5
```

| Flag | Short | Required | Description |
|------|-------|----------|-------------|
| `--market` | `-m` | Yes | Index token symbol |
| `--side` | `-d` | Yes | `long` or `short` |
| `--percent` | `-p` | No | Percentage to close (default: `100`) |
| `--slippage` | | No | Slippage tolerance in % (default: `3`) |

---

### `npm run tp`

Add a take-profit order to an existing position.

```bash
# Take profit on full ETH long at $2800
npm run tp -- --market ETH --side long --price 2800

# Take profit on 50% of BTC short at $70000
npm run tp -- --market BTC --side short --price 70000 --percent 50
```

| Flag | Short | Required | Description |
|------|-------|----------|-------------|
| `--market` | `-m` | Yes | Index token symbol |
| `--side` | `-d` | Yes | `long` or `short` |
| `--price` | `-p` | Yes | Trigger price in USD |
| `--percent` | | No | % of position to close at TP (default: `100`) |

---

### `npm run sl`

Add a stop-loss order to an existing position.

```bash
# Stop loss on ETH long at $2100
npm run sl -- --market ETH --side long --price 2100

# Stop loss on 75% of SOL short at $100
npm run sl -- --market SOL --side short --price 100 --percent 75
```

Same flags as `tp`.

---

### `npm run orders`

See the orders command above.

---

### `npm run cancel`

Cancel a specific order or all pending orders.

```bash
# Cancel all pending orders
npm run cancel -- --all

# Cancel a specific order by key (from 'npm run orders')
npm run cancel -- --key 0xabc123...full_order_key
```

| Flag | Short | Required | Description |
|------|-------|----------|-------------|
| `--key` | `-k` | One of | Full order key to cancel |
| `--all` | `-a` | One of | Cancel all pending orders |

---

## How it works

### Architecture

| Layer | Technology | Used for |
|-------|-----------|----------|
| Read-only data | `GmxApiSdk` (GMX REST API) | Positions, orders, markets — no RPC needed |
| Write operations | `GmxSdk` v1 + viem + RPC | Placing and cancelling orders |
| Balances | viem multicall → Arbitrum RPC | ERC-20 balanceOf in one batched call |
| Prices | GMX oracle API | ETH price for portfolio valuation |

Read-only commands (`balance`, `positions`, `orders`, `markets`) use the GMX REST API and are immune to RPC rate limits.

Write commands (`long`, `short`, `close`, `tp`, `sl`, `cancel`) need an RPC. The default public RPC at `arb1.arbitrum.io/rpc` works but is rate-limited — a private RPC is recommended for reliable operation.

### Order execution

GMX uses a two-phase execution model:

1. You submit an order transaction (handled by this CLI)
2. A GMX keeper picks it up and executes it with fresh oracle prices — typically within 1–30 seconds

To add take-profit or stop-loss orders, use `npm run tp` or `npm run sl` after your position is open.

### Prices and BigInt

All GMX prices and amounts use BigInt scaled to 30 decimal places (`1 USD = 10^30`). Token amounts use their native decimals (USDC = 6, ETH/WETH = 18). The CLI handles all conversions internally.

## Important Notes

- **Never share your private key.** The `.env` file is git-ignored by default.
- **Use higher slippage for close orders.** The default is 3% for close/TP/SL vs 1% for open. If a keeper rejects your order, retry with `--slippage 5`.
- **Stale prices cause rejections.** The CLI always fetches fresh market data before close/TP/SL orders to avoid keeper rejections.
- **Collateral token convention:** Longs use the index token (WETH) as collateral. Shorts use USDC. This is handled automatically.
- **ETH vs WETH:** Pass `--market ETH` — the CLI maps it to the WETH perpetual market on Arbitrum automatically.

## Project Structure

```
src/
├── lib/
│   ├── sdk.ts        # V1 SDK singleton (wallet + RPC, for writes)
│   ├── api.ts        # V2 API SDK singleton (REST, for reads)
│   ├── markets.ts    # Market and token resolution helpers
│   ├── format.ts     # BigInt formatting, tables, colors
│   └── error.ts      # Shared error handler with RPC rate-limit hints
└── commands/
    ├── balance.ts    # Wallet balances via multicall + oracle API
    ├── positions.ts  # Open positions via GMX REST API
    ├── orders.ts     # Pending orders via GMX REST API
    ├── markets.ts    # Market dashboard via GMX REST API
    ├── long.ts       # Open long (market/limit)
    ├── short.ts      # Open short (market/limit)
    ├── close.ts      # Close position (full or partial)
    ├── tp.ts         # Add take-profit to existing position
    ├── sl.ts         # Add stop-loss to existing position
    └── cancel.ts     # Cancel pending orders
```
