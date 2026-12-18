# @fairprop/sdk

TypeScript SDK for [FairProp](https://fairprop.xyz), an on-chain prop-trading desk on Hyperliquid. Trade a FairProp challenge or funded account from a bot.

**No API key.** Your challenge wallet signs everything:

| Action | How it happens |
|---|---|
| Market order, close, payout | A transaction from your wallet, straight to the contracts on HyperEVM |
| Limit, TP and SL orders | EIP-712 signatures. The FairProp keeper submits them when the price crosses |
| Positions, equity, drawdown, fills | Read from the contracts and their events |

Nobody can trade for you without your signature, and every rule is enforced on-chain.

> Status: **0.1, testnet only.** FairProp's next mainnet deployment is in preparation, and mainnet support ships with it. The API may change before 1.0.

## Install

```sh
npm i @fairprop/sdk viem
```

Node 20+ (or any runtime with `fetch` and `crypto.getRandomValues`).

## Quick start

```ts
import { FairProp } from '@fairprop/sdk'

const fp = new FairProp({ privateKey: process.env.PRIVATE_KEY })   // testnet

const [challengeId] = await fp.challenges.list()
console.log(await fp.challenges.state(challengeId))   // equity, drawdown, margin

// Market buy with a bracket
await fp.orders.market({ challengeId, asset: 'BTC', side: 'buy', size: 0.01, leverage: 5, tp: 90_000, sl: 76_000 })

// Resting limit; TP/SL activate once it fills
const { ids } = await fp.orders.limit({ challengeId, asset: 'ETH', side: 'buy', size: 0.5, price: 2_200, leverage: 3, sl: 2_100 })

// Equities and commodities trade on the xyz dex
await fp.orders.market({ challengeId, asset: 'NVDA', side: 'sell', size: 5, leverage: 2 })

fp.fills.watch(challengeId, (fill) => console.log(fill))
await fp.orders.cancel(challengeId, ids[0])
await fp.orders.close({ challengeId, asset: 'BTC' })
```

To get started on testnet:
1. Get a testnet challenge at [testnet.fairprop.xyz](https://testnet.fairprop.xyz), or with `fp.challenges.create(5_000)`. It's free, and connecting the wallet to the app once gets it HYPE for gas from the faucet.
2. Put that wallet's key in a `.env` file in the repo root: `PRIVATE_KEY=0x...` (optionally `CHALLENGE_ID=...`). `.env` is gitignored, so never commit a key anywhere else.
3. Run `examples/read-only.ts`, then `examples/testnet-roundtrip.ts`.

## API

| Call | What it does |
|---|---|
| `fp.markets()` / `fp.market(asset)` / `fp.markPrice(asset)` | Hyperliquid markets with mark price, each with `listed`, `leverage` (the most a new position may use) and `closeOnly`. `asset` is `'BTC'`, `'xyz:NVDA'`, `'NVDA'`, or an asset id |
| `fp.listedMarkets()` | Only the markets FairProp lists, i.e. the ones a position can be opened on |
| `fp.challenges.list()` | Challenge ids owned by the wallet |
| `fp.challenges.create(5_000)` | Start a free challenge (5k / 10k / 25k / 50k), gas only. Same rules, but it never becomes a funded account and never pays out |
| `fp.challenges.buy(5_000)` | Buy a challenge (5k / 10k / 25k / 50k) from the VaultManager: approves and pays the USDC fee. Becomes a funded account when it passes. `buy(5_000, { product: 1 })` buys another product; one whose rules say `instantFunded` is a funded account at once, with no profit target (testnet product 1) |
| `fp.challenges.get(id)` | Status and rules: account size, targets, limits, max leverage, fees, spread, payout minimum, expiry. All fixed when the challenge was bought |
| `fp.challenges.state(id)` | Equity, realized PnL, margin used, drawdown |
| `fp.positions(id)` | Open positions |
| `fp.orders.market({...})` | Market order (transaction). Optional `tp` / `sl` |
| `fp.orders.limit({...})` | Signed limit or stop entry. Optional `tp` / `sl` |
| `fp.orders.tpsl({...})` | TP and/or SL on an open position |
| `fp.orders.close({...})` | Reduce-only market close |
| `fp.orders.open(id)` | Pending signed orders |
| `fp.orders.history(id, limit?)` | Filled, cancelled and failed orders, newest first |
| `fp.orders.cancel(id, nonce)` | Cancel a signed order (and an entry's waiting TP/SL) |
| `fp.fills.watch(id, cb)` | Stream fills from on-chain events (polls every 2s) |
| `fp.fills.history(id)` | Past fills (default: the last 1000 blocks) |
| `fp.payout(fundedChallengeId)` | Withdraw your profit share from a funded account |

Sizes are in asset units (`0.01` BTC) and prices in USD. Helpers `toSzi` / `toPx` convert to contract units (1e18 sizes, 6-decimal prices).

## How it works

### Prices
All prices are Hyperliquid **mainnet** mark prices, on both FairProp networks. FairProp testnet simulates real markets, not Hyperliquid's testnet.

On testnet there is no on-chain oracle, so a market order fills at the price you send. The SDK sends the current mark. The keeper can cancel a challenge whose fills are more than 2% from mark. On mainnet the contract reads mark on-chain, and the price sent becomes a slippage bound (mark ± `slippageBps`).

### Markets and leverage
Only markets on FairProp's list can be opened or added to, and each has its own maximum leverage (BTC, ETH, SOL and the indices 10x; gold and oil 8x; stocks 4x; other crypto 2x). A new position may use the lowest of three: your challenge's `maxLeverage`, the market's `leverage`, and Hyperliquid's own maximum. `fp.markets()` already folds the last two into `leverage`.

Opening on an unlisted market reverts `MarketNotListed`, too much leverage `InvalidLeverage`, and a close-only market `MarketReduceOnly`. Closing and reducing always work, listed or not, so a position is never trapped. The list changes rarely and only with notice; `fp.markets()` re-reads it every minute.

### Signed orders (limit, stop, TP, SL)
- **EIP-712 domain:** `{ name: 'FairProp SimulationEngine', version: '1', chainId, verifyingContract: SimulationEngine }`. Exported as `orderDomain(network)` and `LIMIT_ORDER_TYPES`.
- **Nonces** are random 256-bit values in a bitmap, so any number of orders can be pending.
- **Submission:** the SDK posts the signed order to the FairProp orders API. It checks the signer is the challenge wallet and stores the order.
- **Execution:** the keeper submits the order when mark crosses your price. Passive orders (limits, TPs) fill at your price. Stops fill at your price ∓ 1bp.
- **Brackets:** TP/SL legs attached to an entry wait until the entry fills.
- **Signatures are private.** Orders are public in Firestore, but their signatures are stored where only the keeper can read them, so nobody else can submit your order.
- **If the keeper is down,** orders aren't triggered until it's back. You hold your own signatures and may submit one to the contract yourself (`executeOrder(..., sig)`).

### Cancelling
- `orders.cancel` signs an off-chain `CancelOrder(challengeId, nonce)`. The orders API then marks the order cancelled, and the keeper stops tracking it.
- The nonce is **not** burned on-chain, so the original signature stays technically valid, but only you and the keeper ever held it.
- On mainnet the contract will also require mark to cross your price.
- To make an order unusable for good, let it fill or give it an `expiry`.

### Rate limits
- None on-chain. Your RPC's limits apply; pass your own `rpcUrl` for bots.
- Hyperliquid's public info API is rate-limited per IP. `fp.markets()` caches for 2s.

### Testnet caveats
Testnet trusts the caller's prices:
- Market orders fill at the `fillPx` you send.
- A signed order can be submitted directly at any time, without its price being reached.

The keeper can cancel a challenge whose fills are more than 2% from mark. Testnet results are for building and testing bots, not for proving an edge. Mainnet reads prices on-chain and has neither gap.

## Key security
FairProp is self-custody: whoever holds the challenge wallet's key controls the account. The SDK never sends your key anywhere. It only signs locally.

- **Use a dedicated bot wallet.** Keep it separate from the wallet that holds your funds.
- **Keep the key out of code and git.** Load it from an env var or a secrets manager. The examples read a gitignored `.env` file.
- **Don't hand over the raw key if you can avoid it.** Pass any viem signer instead (AWS/GCP KMS, Turnkey, a Privy server wallet, a hardware wallet):
  ```ts
  new FairProp({ walletClient })   // or { account }
  ```
- **On mainnet, the challenge wallet also receives payouts.** Trading-only agent keys, which can trade but not withdraw (as Hyperliquid's API wallets do), are planned for the next mainnet deployment.

## Rules for bots
Bots are welcome. Automated trading has no extra rules, no bot restrictions, and no consistency or minimum-day rules. Bots follow the same challenge and funded-account rules as manual traders (max drawdown, leverage), and the contracts enforce them.

## Development

```sh
npm i
npm test           # unit tests
LIVE=1 npm test    # also checks the EIP-712 domain against the deployed contracts
npm run build
npm run sync-abis  # after a contract redeploy (from ../fairprop), plus addresses in src/networks.ts
```

[MIT](LICENSE)
