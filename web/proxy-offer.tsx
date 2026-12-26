import { createContext } from "react";

/**
 * The `src` slug of every in-app store entry point; Cloud mode records
 * it with the store events.
 */
export const PROXY_SRC = [
  "sidebar-cart", "profile-dialog", "profile-dialog-check-failed", "import-no-proxy",
  "proxies-no-proxy", "proxies-check", "proxies-check-failed",
  // In-app store only.
  "proxies-tab", "my-proxies-buy-more", "success-buy-more", "direct",
] as const;
export type ProxySrc = (typeof PROXY_SRC)[number];

/**
 * Set when the cloud workspace has the in-app proxy store; store entry
 * points then open it. AXD Browser shows no third-party proxy offers.
 */
export const ProxyStoreContext = createContext<((quantity: number, src: ProxySrc) => void) | null>(null);

