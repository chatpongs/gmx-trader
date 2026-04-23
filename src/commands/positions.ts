import { getAccount } from "../lib/sdk";
import { getApiSdk } from "../lib/api";
import {
  formatUsd,
  formatPrice,
  formatLeverage,
  formatPercentage,
  colorPnl,
  printTable,
} from "../lib/format";
import { runCommand } from "../lib/error";
import chalk from "chalk";

async function main() {
  const account = getAccount();
  const apiSdk = getApiSdk();

  console.log(chalk.bold("\nOpen Positions"));

  const positions = await apiSdk.fetchPositionsInfo({
    address: account.address,
  });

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

  const rows = positions.map((pos: any) => {
    // Parse market name from "ETH/USD [WETH-USDC]" or use indexName
    const marketName = pos.indexName || pos.name?.split(" [")[0] || "???";

    const side = pos.isLong ? chalk.green("LONG") : chalk.red("SHORT");

    const pnlAfterFees = BigInt(pos.pnlAfterFees ?? pos.pnl ?? 0n);
    const pnlPct = BigInt(pos.pnlAfterFeesPercentage ?? pos.pnlPercentage ?? 0n);

    const pnlStr = colorPnl(formatUsd(pnlAfterFees), pnlAfterFees);
    const pnlPctStr = colorPnl(formatPercentage(pnlPct), pnlPct);

    return [
      marketName,
      side,
      formatUsd(BigInt(pos.sizeInUsd)),
      formatUsd(BigInt(pos.collateralUsd)),
      formatLeverage(BigInt(pos.leverage)),
      pos.entryPrice ? formatPrice(BigInt(pos.entryPrice)) : "N/A",
      pos.markPrice ? formatPrice(BigInt(pos.markPrice)) : "N/A",
      pos.liquidationPrice ? formatPrice(BigInt(pos.liquidationPrice)) : "N/A",
      pnlStr,
      pnlPctStr,
    ];
  });

  printTable(headers, rows);
}

runCommand(main);
