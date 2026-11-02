import { HL_INFO_URL } from './networks'

export interface Market {
  /** Hyperliquid name: 'BTC', or 'xyz:NVDA' for equities and commodities. */
  symbol: string
  /** FairProp asset id: the Hyperliquid perp index, or 10000 + index on the xyz dex. */
  assetId: number
  szDecimals: number
  /** Hyperliquid's own maximum leverage for the market. */
  maxLeverage: number
  markPx: number
  /**
   * On FairProp's market list. Only listed markets can be opened or added to; an unlisted one
   * reverts MarketNotListed. Closing and reducing always work, listed or not.
   */
  listed: boolean
  /**
   * The highest leverage a new position here can use: the lower of the market's leverage on the
   * list and Hyperliquid's maximum (0 when not listed). Your challenge's own maximum caps it too
   * (`challenges.get(id).rules.maxLeverage`). Higher reverts InvalidLeverage.
   */
  leverage: number
  /** Close-only right now (this market or all of them paused): MarketReduceOnly on opens and adds. */
  closeOnly: boolean
}

const XYZ_OFFSET = 10_000

type MetaAndCtxs = [
  { universe: { name: string; szDecimals: number; maxLeverage: number; isDelisted?: boolean }[] },
  { markPx?: string }[],
]

async function info<T>(body: unknown): Promise<T> {
  const res = await fetch(HL_INFO_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Hyperliquid info ${res.status}`)
  return res.json() as Promise<T>
}

// MARK, not mid: the keeper's checks and the mainnet engine (precompile 0x806) both use mark.
export async function fetchMarkets(): Promise<Market[]> {
  const markets: Market[] = []
  for (const dex of [undefined, 'xyz'] as const) {
    const [meta, ctxs] = await info<MetaAndCtxs>(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' })
    meta.universe.forEach((a, i) => {
      if (a.isDelisted) return
      markets.push({
        symbol: a.name,
        assetId: (dex ? XYZ_OFFSET : 0) + i,
        szDecimals: a.szDecimals,
        maxLeverage: a.maxLeverage,
        markPx: Number(ctxs[i]?.markPx ?? NaN),
        // Filled in from the engine's market list by FairProp.markets().
        listed: false,
        leverage: 0,
        closeOnly: false,
      })
    })
  }
  return markets
}

/** Accepts 'BTC', 'xyz:NVDA', or 'NVDA' (resolved to xyz when no crypto perp has that name). */
export function findMarket(markets: Market[], asset: string | number): Market {
  const m = typeof asset === 'number'
    ? markets.find((x) => x.assetId === asset)
    : markets.find((x) => x.symbol === asset) ?? markets.find((x) => x.symbol === `xyz:${asset}`)
  if (!m) throw new Error(`unknown market: ${asset}`)
  return m
}
