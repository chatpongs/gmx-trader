import { getAccount, getPublicClient } from "../lib/sdk";
import { formatTokenAmount, printKeyValue } from "../lib/format";
import { runCommand } from "../lib/error";
import chalk from "chalk";
import { parseAbi } from "viem";

// Well-known token addresses on Arbitrum
const TOKENS = {
  USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" as const, decimals: 6 },
  "USDC.e": { address: "0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8" as const, decimals: 6 },
  WETH: { address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1" as const, decimals: 18 },
};

const erc20Abi = parseAbi([
  "function balanceOf(address owner) view returns (uint256)",
]);

async function main() {
  const account = getAccount();
  const publicClient = getPublicClient();

  console.log(chalk.bold("\nWallet Balance"));
  console.log(chalk.dim(`Address: ${account.address}\n`));

  // Batch all balance reads into a single multicall (1 RPC request)
  // and fetch oracle price in parallel (HTTP, no RPC)
  const [multicallResult, ethPriceUsd] = await Promise.all([
    publicClient.multicall({
      contracts: [
        {
          address: TOKENS.USDC.address,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [account.address],
        },
        {
          address: TOKENS["USDC.e"].address,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [account.address],
        },
        {
          address: TOKENS.WETH.address,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [account.address],
        },
      ],
    }),
    fetchEthPrice(),
  ]);

  // Also fetch native ETH balance (separate call since multicall only handles contracts)
  const ethBalance = await publicClient.getBalance({ address: account.address });

  const usdcBalance = multicallResult[0].status === "success" ? multicallResult[0].result : 0n;
  const usdceBalance = multicallResult[1].status === "success" ? multicallResult[1].result : 0n;
  const wethBalance = multicallResult[2].status === "success" ? multicallResult[2].result : 0n;

  const entries: [string, string][] = [
    ["ETH", `${formatTokenAmount(ethBalance, 18, 6)} ETH`],
    ["WETH", `${formatTokenAmount(wethBalance, 18, 6)} WETH`],
    ["USDC", `${formatTokenAmount(usdcBalance, 6, 2)} USDC`],
    ["USDC.e", `${formatTokenAmount(usdceBalance, 6, 2)} USDC.e`],
  ];

  if (ethPriceUsd !== null) {
    entries.push(["", ""]);
    entries.push(["ETH Price", `$${ethPriceUsd.toFixed(2)}`]);

    const totalEthWei = ethBalance + wethBalance;
    const ethValue = (Number(totalEthWei) / 1e18) * ethPriceUsd;
    entries.push(["ETH+WETH Value", `$${ethValue.toFixed(2)}`]);

    const totalUsdc = Number(usdcBalance + usdceBalance) / 1e6;
    entries.push(["Total USDC", `$${totalUsdc.toFixed(2)}`]);

    const totalValue = ethValue + totalUsdc;
    entries.push(["", ""]);
    entries.push([chalk.bold("Total Value"), chalk.bold(`$${totalValue.toFixed(2)}`)]);
  } else {
    const totalUsdc = Number(usdcBalance + usdceBalance) / 1e6;
    entries.push(["Total USDC", `${totalUsdc.toFixed(2)} USDC`]);
  }

  printKeyValue(entries);
}

async function fetchEthPrice(): Promise<number | null> {
  try {
    const res = await fetch("https://arbitrum-api.gmxinfra.io/prices/tickers");
    const tickers = (await res.json()) as any[];
    const ethTicker = tickers.find(
      (t: any) => t.tokenSymbol === "ETH" || t.tokenSymbol === "WETH"
    );
    if (ethTicker) {
      // Ticker prices are scaled by 10^(30 - tokenDecimals)
      // ETH has 18 decimals, so price scale = 10^12
      const priceScale = 10 ** (30 - 18);
      return Number(BigInt(ethTicker.minPrice)) / priceScale;
    }
  } catch {
    // Price fetch is optional
  }
  return null;
}

runCommand(main);
