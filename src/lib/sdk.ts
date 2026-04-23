import "dotenv/config";
import { GmxSdk } from "@gmx-io/sdk";
import {
  createWalletClient,
  createPublicClient,
  http,
  type WalletClient,
  type PublicClient,
} from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { arbitrum } from "viem/chains";

const RPC_URL = process.env.RPC_URL || "https://arb1.arbitrum.io/rpc";

let _account: PrivateKeyAccount | undefined;
let _walletClient: WalletClient | undefined;
let _publicClient: PublicClient | undefined;
let _sdk: GmxSdk | undefined;

function ensureEnv(): { account: PrivateKeyAccount; walletClient: WalletClient; publicClient: PublicClient } {
  if (_account && _walletClient && _publicClient) {
    return { account: _account, walletClient: _walletClient, publicClient: _publicClient };
  }

  const pk = process.env.PRIVATE_KEY;
  if (!pk) {
    console.error("ERROR: PRIVATE_KEY not set in .env file");
    console.error("Copy .env.example to .env and set your private key");
    process.exit(1);
  }

  _account = privateKeyToAccount(pk as `0x${string}`);

  _walletClient = createWalletClient({
    account: _account,
    chain: arbitrum,
    transport: http(RPC_URL),
  });

  _publicClient = createPublicClient({
    chain: arbitrum,
    transport: http(RPC_URL),
  });

  return { account: _account, walletClient: _walletClient, publicClient: _publicClient };
}

export function getSdk(): GmxSdk {
  if (_sdk) return _sdk;

  const { account, walletClient, publicClient } = ensureEnv();

  _sdk = new GmxSdk({
    chainId: 42161,
    rpcUrl: RPC_URL,
    oracleUrl: "https://arbitrum-api.gmxinfra.io",
    subsquidUrl:
      "https://gmx.squids.live/gmx-synthetics-arbitrum:prod/api/graphql",
    account: account.address,
    walletClient,
    publicClient,
  });

  return _sdk;
}

/** Lazy accessor — only initializes when first accessed */
export const sdk = new Proxy({} as GmxSdk, {
  get(_target, prop) {
    return (getSdk() as any)[prop];
  },
});

export function getAccount(): PrivateKeyAccount {
  return ensureEnv().account;
}

export function getPublicClient(): PublicClient {
  return ensureEnv().publicClient;
}

export { RPC_URL };
