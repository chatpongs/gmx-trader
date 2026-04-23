import { getAccount } from "../lib/sdk";
import { getApiSdk } from "../lib/api";
import { formatUsd, formatPrice, printTable } from "../lib/format";
import { runCommand } from "../lib/error";
import chalk from "chalk";

// Order type enum values from GMX
const ORDER_TYPE_LABELS: Record<number, string> = {
  0: "Market Swap",
  1: "Limit Swap",
  2: "Market Increase",
  3: "Limit Increase",
  4: "Market Decrease",
  5: "Take Profit",
  6: "Stop Loss",
  7: "Liquidation",
  8: "Stop Increase",
};

async function main() {
  const account = getAccount();
  const apiSdk = getApiSdk();

  console.log(chalk.bold("\nPending Orders"));

  const orders = await apiSdk.fetchOrders({ address: account.address });

  if (orders.length === 0) {
    console.log(chalk.dim("  No pending orders\n"));
    return;
  }

  const headers = [
    "Order Key",
    "Type",
    "Market",
    "Side",
    "Size",
    "Trigger Price",
  ];

  const rows = orders.map((order: any) => {
    const key = order.key ? order.key.slice(0, 10) + "..." : "N/A";
    const orderType = ORDER_TYPE_LABELS[order.orderType] ?? `Type(${order.orderType})`;

    let market = "N/A";
    let side = "N/A";
    let size = "N/A";
    let triggerPrice = "N/A";

    if (order.marketAddress) {
      market = order.indexName || order.marketName || order.marketAddress.slice(0, 10) + "...";
    }

    if (order.isLong !== undefined) {
      side = order.isLong ? chalk.green("LONG") : chalk.red("SHORT");
    }

    if (order.sizeDeltaUsd) {
      size = formatUsd(BigInt(order.sizeDeltaUsd));
    }

    if (order.triggerPrice && BigInt(order.triggerPrice) > 0n) {
      triggerPrice = formatPrice(BigInt(order.triggerPrice));
    }

    return [key, orderType, market, side, size, triggerPrice];
  });

  printTable(headers, rows);

  // Print full keys for reference
  console.log(chalk.dim("  Full order keys:"));
  for (const order of orders) {
    console.log(chalk.dim(`    ${order.key}`));
  }
  console.log();
}

runCommand(main);
