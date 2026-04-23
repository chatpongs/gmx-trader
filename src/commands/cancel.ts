import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { sdk, getAccount } from "../lib/sdk";
import { getApiSdk } from "../lib/api";
import { runCommand } from "../lib/error";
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
  .check((a) => {
    if (!a.key && !a.all) {
      throw new Error("Must specify --key <orderKey> or --all");
    }
    return true;
  })
  .help()
  .parseSync();

async function main() {
  if (argv.all) {
    const account = getAccount();
    const apiSdk = getApiSdk();
    const orders = await apiSdk.fetchOrders({ address: account.address });

    if (orders.length === 0) {
      console.log(chalk.dim("\nNo pending orders to cancel.\n"));
      return;
    }

    const orderKeys = orders.map((o: any) => o.key).filter(Boolean);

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

runCommand(main);
