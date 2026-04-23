import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { sdk } from "../lib/sdk";
import { fetchMarketsAndTokens } from "../lib/markets";
import chalk from "chalk";

const argv = yargs(hideBin(process.argv))
  .usage("Usage: npm run cancel -- [options]")
  .option("key", {
    alias: "k",
    type: "string",
    describe: "Order key to cancel (from 'npm run orders')",
  })
  .option("all", {
    alias: "a",
    type: "boolean",
    default: false,
    describe: "Cancel all pending orders",
  })
  .check((argv) => {
    if (!argv.key && !argv.all) {
      throw new Error("Must specify --key <orderKey> or --all");
    }
    return true;
  })
  .help()
  .parseSync();

async function main() {
  if (argv.all) {
    // Fetch all orders and cancel them
    const { marketsInfoData, tokensData } = await fetchMarketsAndTokens();
    const { ordersInfoData } = await sdk.orders.getOrders({
      marketsInfoData,
      tokensData,
    });

    const orders = Object.values(ordersInfoData);

    if (orders.length === 0) {
      console.log(chalk.dim("\nNo pending orders to cancel.\n"));
      return;
    }

    const orderKeys = orders.map((o) => o.key);

    console.log(chalk.bold(`\nCancelling ${orderKeys.length} pending order(s)...`));
    for (const key of orderKeys) {
      console.log(chalk.dim(`  ${key}`));
    }
    console.log();

    await sdk.orders.cancelOrders(orderKeys);
    console.log(chalk.green(`Cancelled ${orderKeys.length} order(s) successfully!\n`));
  } else if (argv.key) {
    console.log(chalk.bold("\nCancelling order..."));
    console.log(chalk.dim(`  Key: ${argv.key}\n`));

    await sdk.orders.cancelOrders([argv.key]);
    console.log(chalk.green("Order cancelled successfully!\n"));
  }
}

main().catch((err) => {
  console.error(chalk.red("Error:"), err.message || err);
  process.exit(1);
});
