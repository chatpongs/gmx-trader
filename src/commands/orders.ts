import { sdk } from "../lib/sdk";
import { fetchMarketsAndTokens } from "../lib/markets";
import { formatUsd, formatPrice, printTable } from "../lib/format";
import { OrderType } from "@gmx-io/sdk/types/orders";
import chalk from "chalk";

function orderTypeLabel(type: OrderType): string {
  switch (type) {
    case OrderType.MarketSwap:
      return "Market Swap";
    case OrderType.LimitSwap:
      return "Limit Swap";
    case OrderType.MarketIncrease:
      return "Market Increase";
    case OrderType.LimitIncrease:
      return "Limit Increase";
    case OrderType.MarketDecrease:
      return "Market Decrease";
    case OrderType.LimitDecrease:
      return "Take Profit";
    case OrderType.StopLossDecrease:
      return "Stop Loss";
    case OrderType.StopIncrease:
      return "Stop Increase";
    case OrderType.Liquidation:
      return "Liquidation";
    default:
      return `Unknown(${type})`;
  }
}

async function main() {
  console.log(chalk.bold("\nPending Orders"));

  const { marketsInfoData, tokensData } = await fetchMarketsAndTokens();

  const { ordersInfoData } = await sdk.orders.getOrders({
    marketsInfoData,
    tokensData,
  });

  const orders = Object.values(ordersInfoData);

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
    "Acceptable Price",
  ];

  const rows = orders.map((order) => {
    const key = order.key.slice(0, 10) + "...";

    const type = orderTypeLabel(order.orderType);

    let market = "N/A";
    let side = "N/A";
    let size = "N/A";
    let triggerPrice = "N/A";
    let acceptablePrice = "N/A";

    if (!order.isSwap && !order.isTwap) {
      // Position order
      const indexSymbol =
        order.indexToken.symbol === "WETH"
          ? "ETH"
          : order.indexToken.symbol;
      market = `${indexSymbol}/USD`;
      side = order.isLong ? chalk.green("LONG") : chalk.red("SHORT");
      size = formatUsd(order.sizeDeltaUsd);
      if (order.triggerPrice > 0n) {
        triggerPrice = formatPrice(order.triggerPrice);
      }
      acceptablePrice = formatPrice(order.acceptablePrice);
    } else if (order.isSwap) {
      market = `${order.initialCollateralToken.symbol} -> ${order.targetCollateralToken.symbol}`;
      side = "SWAP";
      size = formatUsd(order.minOutputAmount);
      if (order.triggerPrice > 0n) {
        triggerPrice = formatPrice(order.triggerPrice);
      }
    }

    return [key, type, market, side, size, triggerPrice, acceptablePrice];
  });

  printTable(headers, rows);

  console.log(
    chalk.dim(
      "  Use 'npm run cancel -- --key <full_order_key>' to cancel an order\n"
    )
  );

  // Print full keys for reference
  console.log(chalk.dim("  Full order keys:"));
  for (const order of orders) {
    console.log(chalk.dim(`    ${order.key}`));
  }
  console.log();
}

main().catch((err) => {
  console.error(chalk.red("Error:"), err.message || err);
  process.exit(1);
});
