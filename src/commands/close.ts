import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { sdk, getAccount } from "../lib/sdk";
import { getApiSdk } from "../lib/api";
import { resolveMarket } from "../lib/markets";
import { getDecreasePositionAmounts } from "@gmx-io/sdk/utils/trade";
import type { PositionInfoLoaded } from "@gmx-io/sdk/types/positions";
import { formatUsd, formatPrice } from "../lib/format";
import { runCommand } from "../lib/error";
import chalk from "chalk";

const argv = yargs(hideBin(process.argv))
  .usage("Usage: npm run close -- [options]")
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
  .option("percent", {
    alias: "p",
    type: "number",
    default: 100,
    describe: "Percentage of position to close (default: 100 = full)",
  })
  .option("slippage", {
    type: "number",
    default: 3,
    describe: "Slippage tolerance in % (default: 3)",
  })
  .help()
  .parseSync();

async function main() {
  const isLong = argv.side === "long";
  const account = getAccount();
  const apiSdk = getApiSdk();

  // Fetch position via API (no RPC)
  const positions = await apiSdk.fetchPositionsInfo({ address: account.address });
  const { marketsInfoData, tokensData } = await resolveMarket(argv.market);

  // Find position by matching market address
  const allMarkets = Object.values(marketsInfoData) as any[];
  const targetMarkets = allMarkets.filter((m: any) => {
    const indexToken = tokensData[m.indexTokenAddress];
    const upper = argv.market.toUpperCase();
    const lookupSymbol = upper === "ETH" ? "WETH" : upper;
    return indexToken?.symbol?.toUpperCase() === lookupSymbol && !m.isSpotOnly;
  });
  const targetAddresses = new Set(targetMarkets.map((m: any) => m.marketTokenAddress.toLowerCase()));

  const apiPosition = positions.find(
    (p: any) =>
      targetAddresses.has(p.marketAddress.toLowerCase()) &&
      p.isLong === isLong
  );

  if (!apiPosition) {
    console.error(
      chalk.red(`No ${argv.side} position found for ${argv.market.toUpperCase()}/USD`)
    );
    process.exit(1);
  }

  const marketInfo = marketsInfoData[apiPosition.marketAddress];
  const collateralToken = tokensData[apiPosition.collateralTokenAddress];

  const sizeInUsd = BigInt(apiPosition.sizeInUsd);
  const closePercent = Math.min(Math.max(argv.percent, 1), 100);
  const closeSizeUsd =
    closePercent === 100 ? sizeInUsd : (sizeInUsd * BigInt(closePercent)) / 100n;

  const sideLabel = isLong ? chalk.green("LONG") : chalk.red("SHORT");
  console.log(chalk.bold(`\nClosing ${closePercent}% of ${argv.market.toUpperCase()}/USD ${sideLabel}`));
  console.log(`  Position Size:  ${formatUsd(sizeInUsd)}`);
  console.log(`  Close Amount:   ${formatUsd(closeSizeUsd)}`);
  if (apiPosition.entryPrice) console.log(`  Entry Price:    ${formatPrice(BigInt(apiPosition.entryPrice))}`);
  if (apiPosition.markPrice) console.log(`  Mark Price:     ${formatPrice(BigInt(apiPosition.markPrice))}`);
  if (apiPosition.pnlAfterFees) console.log(`  PnL:            ${formatUsd(BigInt(apiPosition.pnlAfterFees))}`);
  console.log(`  Slippage:       ${argv.slippage}%`);
  console.log();

  const minCollateralUsd = 1000000000000000000000000000000n;
  const minPositionSizeUsd = 1000000000000000000000000000000n;
  const uiFeeFactor = await sdk.utils.getUiFeeFactor();

  const positionForAmounts = {
    ...apiPosition,
    sizeInUsd: BigInt(apiPosition.sizeInUsd),
    sizeInTokens: BigInt(apiPosition.sizeInTokens),
    collateralAmount: BigInt(apiPosition.collateralAmount),
    pendingBorrowingFeesUsd: BigInt(apiPosition.pendingBorrowingFeesUsd ?? 0),
    fundingFeeAmount: BigInt(apiPosition.fundingFeeAmount ?? 0),
    claimableLongTokenAmount: BigInt(apiPosition.claimableLongTokenAmount ?? 0),
    claimableShortTokenAmount: BigInt(apiPosition.claimableShortTokenAmount ?? 0),
    pnl: BigInt(apiPosition.pnl ?? 0),
    marketInfo,
  };

  const decreaseAmounts = getDecreasePositionAmounts({
    marketInfo,
    collateralToken,
    isLong,
    position: positionForAmounts as unknown as PositionInfoLoaded,
    closeSizeUsd,
    keepLeverage: closePercent < 100,
    userReferralInfo: undefined,
    minCollateralUsd,
    minPositionSizeUsd,
    uiFeeFactor,
    isSetAcceptablePriceImpactEnabled: false,
  });

  const slippageBps = Math.round(argv.slippage * 100);

  console.log(chalk.dim("Submitting close order..."));
  await sdk.orders.createDecreaseOrder({
    marketInfo,
    marketsInfoData,
    tokensData,
    isLong,
    allowedSlippage: slippageBps,
    decreaseAmounts,
    collateralToken,
  });

  console.log(chalk.green("Close order submitted successfully!"));
  console.log(chalk.dim("Keeper will execute in 1-30 seconds.\n"));
}

runCommand(main);
