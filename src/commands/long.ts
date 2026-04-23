import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { sdk } from "../lib/sdk";
import { resolveMarket, findToken } from "../lib/markets";
import {
  leverageToBps,
  parseTokenAmount,
} from "../lib/format";
import { runCommand } from "../lib/error";
import chalk from "chalk";

const argv = yargs(hideBin(process.argv))
  .usage("Usage: npm run long -- [options]")
  .option("market", {
    alias: "m",
    type: "string",
    demandOption: true,
    describe: "Index token symbol (ETH, BTC, SOL, etc.)",
  })
  .option("pay", {
    alias: "p",
    type: "number",
    describe: "Collateral amount in USDC",
  })
  .option("size", {
    alias: "s",
    type: "number",
    describe: "Position size in USD",
  })
  .option("leverage", {
    alias: "l",
    type: "number",
    demandOption: true,
    describe: "Leverage multiplier (e.g. 5 for 5x)",
  })
  .option("limit", {
    type: "number",
    describe: "Limit price in USD (omit for market order)",
  })
  .option("slippage", {
    type: "number",
    default: 1,
    describe: "Slippage tolerance in % (default: 1)",
  })
  .check((a) => {
    if (!a.pay && !a.size) {
      throw new Error("Must specify either --pay (collateral) or --size (position size)");
    }
    return true;
  })
  .help()
  .parseSync();

async function main() {
  // Resolve market and token addresses via API (no RPC)
  const resolved = await resolveMarket(argv.market);
  const { marketAddress, longTokenAddress, marketsInfoData, tokensData } = resolved;

  const usdc = findToken(tokensData, "USDC");
  if (!usdc) throw new Error("USDC token not found in market data");

  const longToken = tokensData[longTokenAddress];
  if (!longToken) throw new Error(`Long token not found for ${argv.market}`);

  const slippageBps = Math.round(argv.slippage * 100);
  const leverage = leverageToBps(argv.leverage);

  let payAmount: bigint;
  if (argv.pay) {
    payAmount = parseTokenAmount(argv.pay, usdc.decimals);
  } else {
    const collateral = argv.size! / argv.leverage;
    payAmount = parseTokenAmount(collateral, usdc.decimals);
  }

  const orderType = argv.limit ? "Limit" : "Market";
  const displayPay = argv.pay ?? (argv.size! / argv.leverage).toFixed(2);
  const displaySize = argv.size ?? (argv.pay! * argv.leverage).toFixed(2);

  console.log(chalk.bold(`\nOpening Long ${argv.market.toUpperCase()}/USD`));
  console.log(`  Type:       ${orderType}`);
  console.log(`  Pay:        ${displayPay} USDC`);
  console.log(`  Leverage:   ${argv.leverage}x`);
  console.log(`  Size:       ~$${displaySize}`);
  if (argv.limit) console.log(`  Limit:      $${argv.limit}`);
  console.log(`  Slippage:   ${argv.slippage}%`);
  console.log();

  const orderParams: any = {
    marketAddress,
    payTokenAddress: usdc.address,
    collateralTokenAddress: longToken.address,
    payAmount,
    leverage,
    allowedSlippageBps: slippageBps,
    skipSimulation: true,
    // Pass pre-fetched data so V1 SDK skips its internal getMarketsInfo() RPC call
    marketsInfoData,
    tokensData,
  };

  if (argv.limit) {
    orderParams.limitPrice = parseUsd(argv.limit);
  }

  console.log(chalk.dim("Submitting order..."));
  await sdk.orders.long(orderParams);
  console.log(chalk.green("Order submitted successfully!"));
  console.log(chalk.dim("Keeper will execute in 1-30 seconds.\n"));
}

runCommand(main);
