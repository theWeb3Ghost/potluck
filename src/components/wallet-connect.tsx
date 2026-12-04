"use client";

import { useAccount, useConnect, useDisconnect, useSignMessage } from "wagmi";
import { signIn } from "next-auth/react";
import { SiweMessage } from "siwe";
import { useState } from "react";
import { Button } from "./ui";

/**
 * Web3 sign-in: connect (MetaMask, Coinbase Wallet, WalletConnect, Trust),
 * fetch a one-time SIWE nonce, sign the EIP-4361 message and authenticate.
 */
export function WalletSignIn({ onDone }: { onDone?: () => void }) {
  const { address, isConnected } = useAccount();
  const { connectors, connectAsync } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const { signMessageAsync } = useSignMessage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleWalletSignIn() {
    setError(null);
    setBusy(true);
    try {
      let addr = address;
      if (!addr || !isConnected) {
        const result = await connectAsync({ connector: connectors[0] });
        addr = result.accounts[0];
      }
      if (!addr) throw new Error("No wallet account available");

      const nonceRes = await fetch("/api/auth/wallet/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: addr }),
      });
      const { nonce } = await nonceRes.json();
      if (!nonce) throw new Error("Could not start wallet sign-in");

      const message = new SiweMessage({
        domain: window.location.host,
        address: addr,
        statement: "Sign in to PotLuck",
        uri: window.location.origin,
        version: "1",
        chainId: 8453,
        nonce,
      });
      const prepared = message.prepareMessage();
      const signature = await signMessageAsync({ message: prepared });

      const result = await signIn("wallet", {
        address: addr,
        nonce,
        signature,
        message: prepared,
        redirect: false,
      });
      if (result?.error) throw new Error("Wallet signature rejected");
      onDone?.();
      window.location.href = "/dashboard";
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Wallet sign-in failed";
      if (!msg.includes("UserRejected") && !msg.includes("rejected")) setError(msg);
      else setError(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    try {
      await disconnectAsync();
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="violet" onClick={handleWalletSignIn} disabled={busy}>
        {busy ? "Check your wallet..." : "🦊 Sign in with wallet"}
      </Button>
      <p className="text-xs text-[var(--muted)]">
        MetaMask, Coinbase Wallet, Trust, WalletConnect - works with any EVM wallet on Base.
      </p>
      {isConnected && (
        <button onClick={handleDisconnect} className="text-xs text-[var(--muted)] underline">
          Disconnect wallet
        </button>
      )}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
