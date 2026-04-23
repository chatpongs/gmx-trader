import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { sdk } from "../lib/sdk";
import { resolveMarket, fetchMarketsAndTokens, findToken } from "../lib/markets";
import {
  leverageToBps,
  parseTokenAmount,
  parseUsd,
  formatUsd,
  formatPrice,
} from "../lib/format";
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
  .option("tp", {
    type: "number",
    describe: "Take-profit price in USD",
  })
  .option("sl", {
    type: "number",
    describe: "Stop-loss price in USD",
  })
  .option("slippage", {
    type: "number",
    default: 1,
    describe: "Slippage tolerance in % (default: 1)",
  })
  .check((argv) => {
    if (!argv.pay && !argv.size) {
      throw new Error("Must specify either --pay (collateral) or --size (position size)");
    }
    return true;
  })
  .help()
  .parseSync();

async function main() {
  const { market, marketAddress, longToken } = await resolveMarket(argv.market);
  const { tokensData } = await fetchMarketsAndTokens();
  const usdc = findToken(tokensData, "USDC");

  if (!usdc) throw new Error("USDC token not found");

  const slippageBps = Math.round(argv.slippage * 100);
  const leverage = leverageToBps(argv.leverage);

  // Determine pay amount
  let payAmount: bigint;
  if (argv.pay) {
    payAmount = parseTokenAmount(argv.pay, usdc.decimals);
  } else {
    // size / leverage = collateral needed
    const collateral = argv.size! / argv.leverage;
    payAmount = parseTokenAmount(collateral, usdc.decimals);
  }

  const orderType = argv.limit ? "Limit" : "Market";

  console.log(chalk.bold(`\nOpening Long ${argv.market.toUpperCase()}/USD`));
  console.log(`  Type:       ${orderType}`);
  console.log(`  Pay:        ${argv.pay || (argv.size! / argv.leverage).toFixed(2)} USDC`);
  console.log(`  Leverage:   ${argv.leverage}x`);
  console.log(`  Size:       ~$${argv.size || (argv.pay! * argv.leverage).toFixed(2)}`);
  if (argv.limit) console.log(`  Limit:      $${argv.limit}`);
  console.log(`  Slippage:   ${argv.slippage}%`);
  if (argv.tp) console.log(`  TP:         $${argv.tp}`);
  if (argv.sl) console.log(`  SL:         $${argv.sl}`);
  console.log();

  // Build order params
  const orderParams: any = {
    marketAddress,
    payTokenAddress: usdc.address,
    collateralTokenAddress: longToken.address,
    payAmount,
    leverage,
    allowedSlippageBps: slippageBps,
    skipSimulation: true,
  };

  if (argv.limit) {
    // Convert limit price to 30-decimal BigInt
    orderParams.limitPrice = parseUsd(argv.limit);
  }

  console.log(chalk.dim("Submitting order..."));
  await sdk.orders.long(orderParams);
  console.log(chalk.green("Order submitted successfully!"));
  console.log(chalk.dim("Keeper will execute in 1-30 seconds.\n"));

  // Handle TP/SL if specified
  if (argv.tp || argv.sl) {
    console.log(chalk.dim("Waiting for position to appear before creating TP/SL orders..."));
    await createTpSlOrders(marketAddress, argv.tp, argv.sl);
  }
}

async function createTpSlOrders(
  marketAddress: string,
  tpPrice?: number,
  slPrice?: number
) {
  const { getDecreasePositionAmounts } = await import("@gmx-io/sdk/utils/trade");

  // Poll for position to appear (keeper needs 1-30s)
  let position: any;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const { marketsInfoData, tokensData } = await fetchMarketsAndTokens();
    const positionsInfo = await sdk.positions.getPositionsInfo({
      marketsInfoData,
      tokensData,
      showPnlInLeverage: false,
    });
    position = Object.values(positionsInfo).find(
      (p: any) => p.marketAddress === marketAddress && p.isLong === true
    );
    if (position) break;
    process.stdout.write(".");
  }

  if (!position) {
    console.log(chalk.yellow("\nPosition not found after 120s. Create TP/SL manually."));
    return;
  }
  console.log(chalk.dim("\nPosition found. Creating TP/SL orders..."));

  // Re-fetch fresh data for each order
  const { marketsInfoData, tokensData } = await fetchMarketsAndTokens();
  const marketInfo = marketsInfoData[position.marketAddress];
  const collateralToken = tokensData[position.collateralTokenAddress];
  const { minCollateralUsd, minPositionSizeUsd } =
    await sdk.positions.getPositionsConstants();
  const uiFeeFactor = await sdk.utils.getUiFeeFactor();

  if (tpPrice) {
    const decreaseAmounts = getDecreasePositionAmounts({
      marketInfo,
      collateralToken,
      isLong: true,
      position,
      closeSizeUsd: position.sizeInUsd,
      keepLeverage: false,
      userReferralInfo: undefined,
      minCollateralUsd: minCollateralUsd!,
      minPositionSizeUsd: minPositionSizeUsd!,
      uiFeeFactor,
      isSetAcceptablePriceImpactEnabled: false,
      triggerPrice: parseUsd(tpPrice),
      triggerOrderType: 5 as any, // OrderType.LimitDecrease
      isLimit: true,
    });

    await sdk.orders.createDecreaseOrder({
      marketInfo,
      marketsInfoData,
      tokensData,
      isLong: true,
      allowedSlippage: 300,
      decreaseAmounts,
      collateralToken,
      isTrigger: true,
    });
    console.log(chalk.green(`Take-profit order created at $${tpPrice}`));
  }

  if (slPrice) {
    // Re-fetch for fresh prices
    const fresh = await fetchMarketsAndTokens();
    const freshMarketInfo = fresh.marketsInfoData[position.marketAddress];
    const freshCollateral = fresh.tokensData[position.collateralTokenAddress];

    const freshPositions = await sdk.positions.getPositionsInfo({
      marketsInfoData: fresh.marketsInfoData,
      tokensData: fresh.tokensData,
      showPnlInLeverage: false,
    });
    const freshPos = Object.values(freshPositions).find(
      (p: any) => p.marketAddress === marketAddress && p.isLong === true
    );

    if (freshPos) {
      const decreaseAmounts = getDecreasePositionAmounts({
        marketInfo: freshMarketInfo,
        collateralToken: freshCollateral,
        isLong: true,
        position: freshPos as any,
        closeSizeUsd: freshPos.sizeInUsd,
        keepLeverage: false,
        userReferralInfo: undefined,
        minCollateralUsd: minCollateralUsd!,
        minPositionSizeUsd: minPositionSizeUsd!,
        uiFeeFactor,
        isSetAcceptablePriceImpactEnabled: false,
        triggerPrice: parseUsd(slPrice),
        triggerOrderType: 6 as any, // OrderType.StopLossDecrease
        isLimit: true,
      });

      await sdk.orders.createDecreaseOrder({
        marketInfo: freshMarketInfo,
        marketsInfoData: fresh.marketsInfoData,
        tokensData: fresh.tokensData,
        isLong: true,
        allowedSlippage: 300,
        decreaseAmounts,
        collateralToken: freshCollateral,
        isTrigger: true,
      });
      console.log(chalk.green(`Stop-loss order created at $${slPrice}`));
    }
  }

  console.log();
}

main().catch((err) => {
  console.error(chalk.red("Error:"), err.message || err);
  process.exit(1);
});
