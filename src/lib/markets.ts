import { sdk, withRetry } from "./sdk";
import type { MarketInfo } from "@gmx-io/sdk/types/markets";
import type { TokenData, TokensData } from "@gmx-io/sdk/types/tokens";

export interface ResolvedMarket {
  market: MarketInfo;
  marketAddress: string;
  indexToken: TokenData;
  longToken: TokenData;
  shortToken: TokenData;
}

/**
 * Fetch all markets and tokens from the SDK.
 */
export async function fetchMarketsAndTokens() {
  const { marketsInfoData, tokensData } = await withRetry(
    () => sdk.markets.getMarketsInfo(),
    { label: "getMarketsInfo" }
  );

  if (!marketsInfoData || !tokensData) {
    throw new Error("Failed to fetch markets info from GMX");
  }

  return { marketsInfoData, tokensData };
}

/**
 * Resolve a market by index token symbol (e.g. "ETH", "BTC", "SOL").
 *
 * On Arbitrum, perpetual markets use "WETH" as the index token symbol,
 * while "ETH" symbol markets are spot-only swap pools. This function
 * handles that mapping automatically.
 */
export async function resolveMarket(symbol: string): Promise<ResolvedMarket> {
  const { marketsInfoData, tokensData } = await fetchMarketsAndTokens();

  // Normalize: ETH -> WETH on Arbitrum for perpetual markets
  const lookupSymbol = symbol.toUpperCase() === "ETH" ? "WETH" : symbol.toUpperCase();

  const market = Object.values(marketsInfoData).find((m) => {
    const indexToken = tokensData[m.indexTokenAddress];
    return (
      indexToken &&
      indexToken.symbol.toUpperCase() === lookupSymbol &&
      !m.isSpotOnly
    );
  });

  if (!market) {
    const available = getAvailableMarketSymbols(marketsInfoData, tokensData);
    throw new Error(
      `Market not found for symbol "${symbol}". Available: ${available.join(", ")}`
    );
  }

  return {
    market,
    marketAddress: market.marketTokenAddress,
    indexToken: tokensData[market.indexTokenAddress],
    longToken: tokensData[market.longTokenAddress],
    shortToken: tokensData[market.shortTokenAddress],
  };
}

/**
 * Find a token by symbol from tokensData.
 */
export function findToken(
  tokensData: TokensData,
  symbol: string
): TokenData | undefined {
  return Object.values(tokensData).find(
    (t) => t.symbol.toUpperCase() === symbol.toUpperCase()
  );
}

/**
 * Get list of available perpetual market symbols.
 */
export function getAvailableMarketSymbols(
  marketsInfoData: Record<string, MarketInfo>,
  tokensData: TokensData
): string[] {
  const symbols = new Set<string>();
  for (const m of Object.values(marketsInfoData)) {
    if (m.isSpotOnly) continue;
    const indexToken = tokensData[m.indexTokenAddress];
    if (indexToken) {
      // Display ETH instead of WETH for user-friendliness
      const display =
        indexToken.symbol === "WETH" ? "ETH" : indexToken.symbol;
      symbols.add(display);
    }
  }
  return Array.from(symbols).sort();
}
