import { getApiSdk } from "./api";

export interface ResolvedMarket {
  marketAddress: string;
  indexTokenAddress: string;
  longTokenAddress: string;
  shortTokenAddress: string;
  indexSymbol: string;
  // Pre-built lookup maps ready to pass to V1 SDK orders.long/short/etc.
  marketsInfoData: Record<string, any>;
  tokensData: Record<string, any>;
}

let _cachedData:
  | { marketsInfoData: Record<string, any>; tokensData: Record<string, any>; ts: number }
  | undefined;

const CACHE_TTL_MS = 30_000; // 30 seconds — prices change, but addresses don't

/**
 * Fetch markets and tokens from the GMX REST API and build the lookup
 * maps that V1 SDK methods (orders.long, orders.short, etc.) expect.
 *
 * This avoids the heavy RPC multicall that sdk.markets.getMarketsInfo() does.
 */
export async function fetchMarketsAndTokens(): Promise<{
  marketsInfoData: Record<string, any>;
  tokensData: Record<string, any>;
}> {
  const now = Date.now();
  if (_cachedData && now - _cachedData.ts < CACHE_TTL_MS) {
    return { marketsInfoData: _cachedData.marketsInfoData, tokensData: _cachedData.tokensData };
  }

  const apiSdk = getApiSdk();
  const [rawMarkets, rawTokens] = await Promise.all([
    apiSdk.fetchMarketsInfo(),
    apiSdk.fetchTokensData(),
  ]);

  // Build tokensData: { [address]: TokenData }
  const tokensData: Record<string, any> = {};
  for (const t of rawTokens) {
    tokensData[t.address] = t;
    // Also index by wrappedAddress so lookups work both ways
    if ((t as any).wrappedAddress) {
      tokensData[(t as any).wrappedAddress] = t;
    }
  }

  // Build marketsInfoData: { [marketAddress]: MarketInfo }
  // V1 SDK expects marketInfo to have embedded token objects (indexToken, longToken, shortToken)
  const marketsInfoData: Record<string, any> = {};
  for (const m of rawMarkets) {
    const indexToken = tokensData[m.indexTokenAddress];
    const longToken = tokensData[m.longTokenAddress];
    const shortToken = tokensData[m.shortTokenAddress];

    marketsInfoData[m.marketTokenAddress] = {
      ...m,
      // V1 SDK reads marketInfo.indexToken as a full token object
      indexToken,
      longToken,
      shortToken,
    };
  }

  _cachedData = { marketsInfoData, tokensData, ts: now };
  return { marketsInfoData, tokensData };
}

/**
 * Resolve a market by index token symbol (e.g. "ETH", "BTC", "SOL").
 *
 * On Arbitrum, ETH perpetual markets use "WETH" as the index token symbol
 * internally. Passing "ETH" is handled automatically.
 */
export async function resolveMarket(symbol: string): Promise<ResolvedMarket> {
  const { marketsInfoData, tokensData } = await fetchMarketsAndTokens();

  const upper = symbol.toUpperCase();
  // ETH -> match WETH on Arbitrum
  const lookupSymbol = upper === "ETH" ? "WETH" : upper;

  const market = Object.values(marketsInfoData).find((m: any) => {
    const indexToken = tokensData[m.indexTokenAddress];
    return (
      indexToken &&
      indexToken.symbol.toUpperCase() === lookupSymbol &&
      !m.isSpotOnly
    );
  }) as any;

  if (!market) {
    const available = getAvailableMarketSymbols(marketsInfoData, tokensData);
    throw new Error(
      `Market not found for symbol "${symbol}". Available: ${available.join(", ")}`
    );
  }

  const indexToken = tokensData[market.indexTokenAddress] as any;
  const displaySymbol =
    indexToken?.symbol === "WETH" ? "ETH" : indexToken?.symbol || upper;

  return {
    marketAddress: market.marketTokenAddress,
    indexTokenAddress: market.indexTokenAddress,
    longTokenAddress: market.longTokenAddress,
    shortTokenAddress: market.shortTokenAddress,
    indexSymbol: displaySymbol,
    marketsInfoData,
    tokensData,
  };
}

/**
 * Find a token by symbol from tokensData.
 */
export function findToken(
  tokensData: Record<string, any>,
  symbol: string
): any | undefined {
  return Object.values(tokensData).find(
    (t: any) => t.symbol?.toUpperCase() === symbol.toUpperCase()
  );
}

/**
 * Get list of available perpetual market symbols.
 */
export function getAvailableMarketSymbols(
  marketsInfoData: Record<string, any>,
  tokensData: Record<string, any>
): string[] {
  const symbols = new Set<string>();
  for (const m of Object.values(marketsInfoData) as any[]) {
    if (m.isSpotOnly) continue;
    const indexToken = tokensData[m.indexTokenAddress];
    if (indexToken) {
      const display =
        indexToken.symbol === "WETH" ? "ETH" : indexToken.symbol;
      symbols.add(display);
    }
  }
  return Array.from(symbols).sort();
}
