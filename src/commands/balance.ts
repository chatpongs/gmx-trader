import { getAccount, getPublicClient } from "../lib/sdk";
import { fetchMarketsAndTokens, findToken } from "../lib/markets";
import {
  formatTokenAmount,
  formatUsd,
  printKeyValue,
} from "../lib/format";
import chalk from "chalk";

async function main() {
  const account = getAccount();
  const publicClient = getPublicClient();

  console.log(chalk.bold("\nWallet Balance"));
  console.log(chalk.dim(`Address: ${account.address}\n`));

  // Fetch ETH balance directly via viem
  const ethBalance = await publicClient.getBalance({
    address: account.address,
  });

  // Fetch token data (includes USDC balance from SDK)
  const { tokensData } = await fetchMarketsAndTokens();

  const usdc = findToken(tokensData, "USDC");
  const usdcNative = findToken(tokensData, "USDC.e");
  const weth = findToken(tokensData, "WETH");

  const entries: [string, string][] = [
    ["ETH", `${formatTokenAmount(ethBalance, 18, 6)} ETH`],
  ];

  if (weth?.balance !== undefined) {
    entries.push(["WETH", `${formatTokenAmount(weth.balance, 18, 6)} WETH`]);
  }

  if (usdc) {
    const balance = usdc.balance ?? 0n;
    entries.push([
      "USDC",
      `${formatTokenAmount(balance, usdc.decimals, 2)} USDC`,
    ]);
  }

  if (usdcNative) {
    const balance = usdcNative.balance ?? 0n;
    entries.push([
      "USDC.e",
      `${formatTokenAmount(balance, usdcNative.decimals, 2)} USDC.e`,
    ]);
  }

  // Show prices
  if (weth?.prices) {
    const ethPrice = weth.prices.minPrice;
    entries.push(["ETH Price", formatUsd(ethPrice)]);

    // Calculate total ETH value in USD
    const totalEth = ethBalance + (weth.balance ?? 0n);
    const ethValueUsd = (totalEth * ethPrice) / 10n ** 18n;
    entries.push(["ETH Value", formatUsd(ethValueUsd)]);
  }

  if (usdc) {
    const usdcBalance = usdc.balance ?? 0n;
    const usdceBalance = usdcNative?.balance ?? 0n;
    const totalUsdc = usdcBalance + usdceBalance;
    entries.push([
      "Total USDC",
      `${formatTokenAmount(totalUsdc, usdc.decimals, 2)} USDC`,
    ]);
  }

  printKeyValue(entries);
}

main().catch((err) => {
  console.error(chalk.red("Error:"), err.message || err);
  process.exit(1);
});
