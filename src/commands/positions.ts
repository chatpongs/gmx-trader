import { sdk } from "../lib/sdk";
import { fetchMarketsAndTokens } from "../lib/markets";
import {
  formatUsd,
  formatPrice,
  formatLeverage,
  formatPercentage,
  colorPnl,
  printTable,
} from "../lib/format";
import chalk from "chalk";

async function main() {
  console.log(chalk.bold("\nOpen Positions"));

  const { marketsInfoData, tokensData } = await fetchMarketsAndTokens();

  const positionsInfo = await sdk.positions.getPositionsInfo({
    marketsInfoData,
    tokensData,
    showPnlInLeverage: false,
  });

  const positions = Object.values(positionsInfo);

  if (positions.length === 0) {
    console.log(chalk.dim("  No open positions\n"));
    return;
  }

  const headers = [
    "Market",
    "Side",
    "Size",
    "Collateral",
    "Leverage",
    "Entry",
    "Mark",
    "Liq. Price",
    "PnL",
    "PnL %",
  ];

  const rows = positions.map((pos) => {
    const indexSymbol =
      pos.indexToken.symbol === "WETH" ? "ETH" : pos.indexToken.symbol;
    const side = pos.isLong ? chalk.green("LONG") : chalk.red("SHORT");

    const pnlStr = colorPnl(formatUsd(pos.pnlAfterFees), pos.pnlAfterFees);
    const pnlPctStr = colorPnl(
      formatPercentage(pos.pnlAfterFeesPercentage),
      pos.pnlAfterFeesPercentage
    );

    return [
      `${indexSymbol}/USD`,
      side,
      formatUsd(pos.sizeInUsd),
      formatUsd(pos.collateralUsd),
      formatLeverage(pos.leverage),
      pos.entryPrice ? formatPrice(pos.entryPrice) : "N/A",
      formatPrice(pos.markPrice),
      pos.liquidationPrice ? formatPrice(pos.liquidationPrice) : "N/A",
      pnlStr,
      pnlPctStr,
    ];
  });

  printTable(headers, rows);
}

main().catch((err) => {
  console.error(chalk.red("Error:"), err.message || err);
  process.exit(1);
});
