import chalk from "chalk";

// GMX uses 30 decimals for USD values
const USD_DECIMALS = 30n;
const USD_FACTOR = 10n ** USD_DECIMALS;

// Basis points: 10000 = 1x, 50000 = 5x
const BPS_FACTOR = 10000n;

/**
 * Format a BigInt token amount to human-readable string.
 * @param amount - Raw BigInt amount
 * @param decimals - Token decimals (e.g. 6 for USDC, 18 for ETH)
 * @param displayDecimals - Number of decimal places to show
 */
export function formatTokenAmount(
  amount: bigint,
  decimals: number,
  displayDecimals: number = 4
): string {
  const factor = 10n ** BigInt(decimals);
  const whole = amount / factor;
  const remainder = amount % factor;

  if (remainder === 0n) return whole.toString();

  const remainderStr = remainder.toString().padStart(decimals, "0");
  const trimmed = remainderStr.slice(0, displayDecimals);

  // Remove trailing zeros
  const cleaned = trimmed.replace(/0+$/, "");
  if (!cleaned) return whole.toString();

  return `${whole}.${cleaned}`;
}

/**
 * Format a GMX 30-decimal USD value to human-readable string.
 */
export function formatUsd(
  usdValue: bigint,
  displayDecimals: number = 2
): string {
  return "$" + formatTokenAmount(usdValue, 30, displayDecimals);
}

/**
 * Format a GMX 30-decimal price to human-readable string.
 */
export function formatPrice(
  price: bigint,
  displayDecimals: number = 2
): string {
  return "$" + formatTokenAmount(price, 30, displayDecimals);
}

/**
 * Convert a human-readable USD amount to GMX 30-decimal BigInt.
 */
export function parseUsd(amount: number): bigint {
  // Multiply in two steps to avoid floating point issues
  const intPart = Math.floor(amount);
  const fracPart = amount - intPart;
  const fracScaled = BigInt(Math.round(fracPart * 1e10)) * 10n ** 20n;
  return BigInt(intPart) * USD_FACTOR + fracScaled;
}

/**
 * Convert a human-readable token amount to BigInt with given decimals.
 */
export function parseTokenAmount(amount: number, decimals: number): bigint {
  const factor = 10 ** decimals;
  return BigInt(Math.round(amount * factor));
}

/**
 * Convert leverage multiplier (e.g. 5 for 5x) to basis points BigInt.
 */
export function leverageToBps(leverage: number): bigint {
  return BigInt(Math.round(leverage * 10000));
}

/**
 * Format a BigInt basis-point leverage to human-readable string (e.g. "5.0x").
 */
export function formatLeverage(leverageBps: bigint | undefined): string {
  if (!leverageBps) return "N/A";
  const lev = Number(leverageBps) / 10000;
  return `${lev.toFixed(1)}x`;
}

/**
 * Format a percentage from BigInt basis points.
 */
export function formatPercentage(bps: bigint, displayDecimals: number = 2): string {
  const pct = Number(bps) / 100;
  return `${pct.toFixed(displayDecimals)}%`;
}

/**
 * Color a PnL value: green if positive, red if negative.
 */
export function colorPnl(value: string, amount: bigint): string {
  if (amount > 0n) return chalk.green(value);
  if (amount < 0n) return chalk.red(value);
  return value;
}

/**
 * Print a formatted table to console.
 */
export function printTable(
  headers: string[],
  rows: string[][],
  title?: string
) {
  if (title) {
    console.log(chalk.bold.underline(`\n${title}`));
  }

  // Calculate column widths
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => stripAnsi(r[i] || "").length))
  );

  // Print header
  const headerLine = headers
    .map((h, i) => h.padEnd(widths[i]))
    .join("  ");
  console.log(chalk.bold(headerLine));
  console.log(chalk.dim("-".repeat(headerLine.length)));

  // Print rows
  for (const row of rows) {
    const line = row
      .map((cell, i) => {
        const stripped = stripAnsi(cell || "");
        const padding = widths[i] - stripped.length;
        return (cell || "") + " ".repeat(Math.max(0, padding));
      })
      .join("  ");
    console.log(line);
  }

  if (rows.length === 0) {
    console.log(chalk.dim("  (none)"));
  }
  console.log();
}

/**
 * Strip ANSI color codes from a string for width calculation.
 */
function stripAnsi(str: string): string {
  // eslint-disable-next-line no-control-regex
  return str.replace(/\x1b\[[0-9;]*m/g, "");
}

/**
 * Print a key-value summary block.
 */
export function printKeyValue(entries: [string, string][]) {
  const maxKey = Math.max(...entries.map(([k]) => k.length));
  for (const [key, value] of entries) {
    console.log(`  ${chalk.dim(key.padEnd(maxKey))}  ${value}`);
  }
  console.log();
}
