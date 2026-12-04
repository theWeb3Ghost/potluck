"use client";

import { SessionProvider } from "next-auth/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import { base, baseSepolia } from "wagmi/chains";
import { http, createConfig } from "wagmi";
import { injected, coinbaseWallet } from "wagmi/connectors";
import { useState, type ReactNode } from "react";

/**
 * Global providers: session, react-query and wagmi (Base + Base Sepolia).
 * WalletConnect (Reown) support is added via NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
 * injected (MetaMask/Trust/Rabby) and Coinbase Wallet work with zero config.
 */

const chainRpc = process.env.NEXT_PUBLIC_BASE_RPC_URL || "https://mainnet.base.org";
const testnetRpc = process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org";
const wcProjectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "";

export function buildWagmiConfig() {
  let connectors = [
    injected({ shimDisconnect: true }),
    coinbaseWallet({ appName: "PotLuck", preference: "all" }),
  ];
  // WalletConnect requires a project id from https://cloud.reown.com
  if (wcProjectId) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { walletConnect } = require("wagmi/connectors") as typeof import("wagmi/connectors");
    connectors = [
      injected({ shimDisconnect: true }),
      walletConnect({ projectId: wcProjectId, showQrModal: true }),
      coinbaseWallet({ appName: "PotLuck", preference: "all" }),
    ];
  }

  return createConfig({
    chains: [base, baseSepolia],
    connectors,
    transports: {
      [base.id]: http(chainRpc),
      [baseSepolia.id]: http(testnetRpc),
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const [wagmiConfig] = useState(() => buildWagmiConfig());

  return (
    <SessionProvider>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </WagmiProvider>
    </SessionProvider>
  );
}
