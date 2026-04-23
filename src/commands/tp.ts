import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { sdk } from "../lib/sdk";
import { fetchMarketsAndTokens, resolveMarket } from "../lib/markets";
import { getDecreasePositionAmounts } from "@gmx-io/sdk/utils/trade";
import type { PositionInfoLoaded } from "@gmx-io/sdk/types/positions";
import { formatUsd, formatPrice, parseUsd } from "../lib/format";
import chalk from "chalk";

const argv = yargs(hideBin(process.argv))
  .usage("Usage: npm run tp -- [options]")
  .option("market", {
    alias: "m",
    type: "string",
    demandOption: true,
    describe: "Index token symbol (ETH, BTC, SOL, etc.)",
  })
  .option("side", {
    alias: "d",
    type: "string",
    demandOption: true,
    choices: ["long", "short"] as const,
    describe: "Position side: long or short",
  })
  .option("price", {
    alias: "p",
    type: "number",
    demandOption: true,
    describe: "Take-profit trigger price in USD",
  })
  .option("percent", {
    type: "number",
    default: 100,
    describe: "Percentage of position to close at TP (default: 100)",
  })
  .help()
  .parseSync();

async function main() {
  const isLong = argv.side === "long";
  const { marketAddress } = await resolveMarket(argv.market);

  // Fetch fresh data
  const { marketsInfoData, tokensData } = await fetchMarketsAndTokens();

  const positionsInfo = await sdk.positions.getPositionsInfo({
    marketsInfoData,
    tokensData,
    showPnlInLeverage: false,
  });

  const position = Object.values(positionsInfo).find(
    (p) => p.marketAddress === marketAddress && p.isLong === isLong
  );

  if (!position) {
    console.error(
      chalk.red(
        `No ${argv.side} position found for ${argv.market.toUpperCase()}/USD`
      )
    );
    process.exit(1);
  }

  const closePercent = Math.min(Math.max(argv.percent, 1), 100);
  const closeSizeUsd =
    closePercent === 100
      ? position.sizeInUsd
      : (position.sizeInUsd * BigInt(closePercent)) / 100n;

  const sideLabel = isLong ? chalk.green("LONG") : chalk.red("SHORT");
  console.log(
    chalk.bold(
      `\nCreating Take-Profit for ${argv.market.toUpperCase()}/USD ${sideLabel}`
    )
  );
  console.log(`  Position Size:  ${formatUsd(position.sizeInUsd)}`);
  console.log(`  Close:          ${closePercent}% (${formatUsd(closeSizeUsd)})`);
  console.log(`  Trigger Price:  $${argv.price}`);
  console.log(`  Entry Price:    ${position.entryPrice ? formatPrice(position.entryPrice) : "N/A"}`);
  console.log(`  Mark Price:     ${formatPrice(position.markPrice)}`);
  console.log();

  const marketInfo = marketsInfoData[position.marketAddress];
  const collateralToken = tokensData[position.collateralTokenAddress];
  const { minCollateralUsd, minPositionSizeUsd } =
    await sdk.positions.getPositionsConstants();
  const uiFeeFactor = await sdk.utils.getUiFeeFactor();

  const triggerPrice = parseUsd(argv.price);

  const decreaseAmounts = getDecreasePositionAmounts({
    marketInfo,
    collateralToken,
    isLong,
    position: position as PositionInfoLoaded,
    closeSizeUsd,
    keepLeverage: closePercent < 100,
    userReferralInfo: undefined,
    minCollateralUsd: minCollateralUsd!,
    minPositionSizeUsd: minPositionSizeUsd!,
    uiFeeFactor,
    isSetAcceptablePriceImpactEnabled: false,
    triggerPrice,
    triggerOrderType: 5 as any, // OrderType.LimitDecrease
    isLimit: true,
  });

  console.log(chalk.dim("Submitting take-profit order..."));
  await sdk.orders.createDecreaseOrder({
    marketInfo,
    marketsInfoData,
    tokensData,
    isLong,
    allowedSlippage: 300,
    decreaseAmounts,
    collateralToken,
    isTrigger: true,
  });

  console.log(chalk.green(`Take-profit order created at $${argv.price}!`));
  console.log(
    chalk.dim("Order will trigger when oracle price reaches the target.\n")
  );
}

main().catch((err) => {
  console.error(chalk.red("Error:"), err.message || err);
  process.exit(1);
});
