import chalk from "chalk";

/**
 * Wrap a command's main function with standard error handling.
 * Shows friendly messages for common errors like RPC rate limits.
 */
export function runCommand(fn: () => Promise<void>): void {
  fn().catch((err) => {
    const msg = err?.message || err?.details || String(err);

    if (
      msg.includes("Rate Limit") ||
      msg.includes("rate limit") ||
      msg.includes("429") ||
      msg.includes("Too Many Requests")
    ) {
      console.error(chalk.red("\nRPC Rate Limit Hit"));
      console.error(
        chalk.dim(
          "The public Arbitrum RPC has strict rate limits.\n" +
            "Set RPC_URL in your .env file to a private RPC provider.\n" +
            "Free options: Alchemy, Infura, Ankr, BlastAPI\n" +
            "See .env.example for details.\n"
        )
      );
    } else {
      console.error(chalk.red("Error:"), msg);
    }
    process.exit(1);
  });
}
