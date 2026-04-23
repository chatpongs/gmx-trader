import { fetchMarketsAndTokens } from "../lib/markets";
import { formatUsd, formatPrice, printTable } from "../lib/format";
import chalk from "chalk";

async function main() {
  console.log(chalk.bold("\nGMX Markets Overview (Arbitrum)"));

  const { marketsInfoData, tokensData } = await fetchMarketsAndTokens();

  const markets = Object.values(marketsInfoData).filter((m) => !m.isSpotOnly);

  // Sort by total open interest descending
  markets.sort((a, b) => {
    const oiA = a.longInterestUsd + a.shortInterestUsd;
    const oiB = b.longInterestUsd + b.shortInterestUsd;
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

  const rows = markets.map((m) => {
    const indexToken = tokensData[m.indexTokenAddress];
    const symbol =
      indexToken?.symbol === "WETH" ? "ETH" : indexToken?.symbol || "???";

    // Current price from index token
    const price = indexToken?.prices?.minPrice
      ? formatPrice(indexToken.prices.minPrice)
      : "N/A";

    const longOI = m.longInterestUsd;
    const shortOI = m.shortInterestUsd;
    const totalOI = longOI + shortOI;

    // OI ratio
    let oiRatio = "N/A";
    if (totalOI > 0n) {
      const longPct = Number((longOI * 10000n) / totalOI) / 100;
      const shortPct = Number((shortOI * 10000n) / totalOI) / 100;
      const ratioStr = `${longPct.toFixed(0)}/${shortPct.toFixed(0)}`;
      // Color based on imbalance
      if (longPct > 65) {
        oiRatio = chalk.yellow(ratioStr);
      } else if (shortPct > 65) {
        oiRatio = chalk.cyan(ratioStr);
      } else {
        oiRatio = chalk.green(ratioStr);
      }
    }

    // Pool sizes in USD
    const longToken = tokensData[m.longTokenAddress];
    const shortToken = tokensData[m.shortTokenAddress];
    let longPoolUsd = "N/A";
    let shortPoolUsd = "N/A";

    if (longToken?.prices && m.longPoolAmount) {
      const val =
        (m.longPoolAmount * longToken.prices.minPrice) /
        10n ** BigInt(longToken.decimals);
      longPoolUsd = formatUsd(val, 0);
    }

    if (shortToken?.prices && m.shortPoolAmount) {
      const val =
        (m.shortPoolAmount * shortToken.prices.minPrice) /
        10n ** BigInt(shortToken.decimals);
      shortPoolUsd = formatUsd(val, 0);
    }

    return [
      `${symbol}/USD`,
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
    chalk.dim(
      "  favorable funding rates for the minority side.\n"
    )
  );
}

main().catch((err) => {
  console.error(chalk.red("Error:"), err.message || err);
  process.exit(1);
});
