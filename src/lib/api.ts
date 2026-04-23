import { GmxApiSdk } from "@gmx-io/sdk/v2";

let _apiSdk: GmxApiSdk | undefined;

/**
 * Get the API-based SDK instance (read-only, no RPC needed).
 * Uses GMX REST API instead of heavy RPC multicalls.
 */
export function getApiSdk(): GmxApiSdk {
  if (!_apiSdk) {
    _apiSdk = new GmxApiSdk({ chainId: 42161 });
  }
  return _apiSdk;
}
