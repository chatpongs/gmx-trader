import { getApiSdk } from "../lib/api";
import { formatUsd, formatPrice, printTable } from "../lib/format";
import { runCommand } from "../lib/error";
import chalk from "chalk";

async function main() {
  console.log(chalk.bold("\nGMX Markets Overview (Arbitrum)"));

  const apiSdk = getApiSdk();

  // Fetch markets and tokens in parallel (both are HTTP calls, no RPC)
  const [markets, tokens] = await Promise.all([
    apiSdk.fetchMarketsInfo(),
    apiSdk.fetchTokensData(),
  ]);

  // Build token lookup by address
  const tokenMap = new Map<string, any>();
  for (const t of tokens) {
    tokenMap.set(t.address.toLowerCase(), t);
    if (t.wrappedAddress) {
      tokenMap.set(t.wrappedAddress.toLowerCase(), t);
    }
  }

  // Filter to perpetual markets only
  const perpMarkets = markets.filter((m: any) => !m.isSpotOnly);

  // Sort by total open interest descending
  perpMarkets.sort((a: any, b: any) => {
    const oiA = BigInt(a.longInterestUsd ?? 0n) + BigInt(a.shortInterestUsd ?? 0n);
    const oiB = BigInt(b.longInterestUsd ?? 0n) + BigInt(b.shortInterestUsd ?? 0n);
    return oiB > oiA ? 1 : oiB < oiA ? -1 : 0;
  });

  const headers = [
    "Market",
    "Price",
    "Long OI",
    "Short OI",
    "Total OI",
    "OI Ratio (L/S)",
    "Long Pool",
    "Short Pool",
  ];

  const rows = perpMarkets.map((m: any) => {
    // Parse market name: "ETH/USD [WETH-USDC]" -> "ETH/USD"
    const name = m.name?.split(" [")[0] || "???";

    // Find index token price
    const indexToken = tokenMap.get(m.indexTokenAddress?.toLowerCase());
    const price = indexToken?.prices?.minPrice
      ? formatPrice(BigInt(indexToken.prices.minPrice))
      : "N/A";

    const longOI = BigInt(m.longInterestUsd ?? 0n);
    const shortOI = BigInt(m.shortInterestUsd ?? 0n);
    const totalOI = longOI + shortOI;

    // OI ratio
    let oiRatio = "N/A";
    if (totalOI > 0n) {
      const longPct = Number((longOI * 10000n) / totalOI) / 100;
      const shortPct = Number((shortOI * 10000n) / totalOI) / 100;
      const ratioStr = `${longPct.toFixed(0)}/${shortPct.toFixed(0)}`;
      if (longPct > 65) {
        oiRatio = chalk.yellow(ratioStr);
      } else if (shortPct > 65) {
        oiRatio = chalk.cyan(ratioStr);
      } else {
        oiRatio = chalk.green(ratioStr);
      }
    }

    // Pool sizes
    const longToken = tokenMap.get(m.longTokenAddress?.toLowerCase());
    const shortToken = tokenMap.get(m.shortTokenAddress?.toLowerCase());
    let longPoolUsd = "N/A";
    let shortPoolUsd = "N/A";

    if (longToken?.prices && m.longPoolAmount) {
      const val =
        (BigInt(m.longPoolAmount) * BigInt(longToken.prices.minPrice)) /
        10n ** BigInt(longToken.decimals);
      longPoolUsd = formatUsd(val, 0);
    }

    if (shortToken?.prices && m.shortPoolAmount) {
      const val =
        (BigInt(m.shortPoolAmount) * BigInt(shortToken.prices.minPrice)) /
        10n ** BigInt(shortToken.decimals);
      shortPoolUsd = formatUsd(val, 0);
    }

    return [
      name,
      price,
      formatUsd(longOI, 0),
      formatUsd(shortOI, 0),
      formatUsd(totalOI, 0),
      oiRatio,
      longPoolUsd,
      shortPoolUsd,
    ];
  });

  printTable(headers, rows);

  console.log(chalk.dim("  Tip: Markets with skewed OI (>65%) may offer"));
  console.log(
    chalk.dim("  favorable funding rates for the minority side.\n")
  );
}

runCommand(main);
