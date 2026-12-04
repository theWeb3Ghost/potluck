"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card, Button, Input, Select, Alert, Stat, money } from "@/components/ui";

type Me = {
  user: { id: string; creditBalance: number; totalDeposited: number; totalWon: number; name: string } | null;
};

type Ledger = {
  entries: { id: string; type: string; amountCredits: number; description?: string | null; createdAt: string }[];
};

type Payouts = { myPayouts: { id: string; amountCredits: number; method: string; status: string; createdAt: string }[] };

const CREDIT_PACKS = [
  { id: "CREDITS_5", label: "$5 - 500 credits" },
  { id: "CREDITS_20", label: "$20 - 2,000 credits" },
  { id: "CREDITS_50", label: "$50 - 5,000 credits" },
];

export default function WalletPage() {
  const qc = useQueryClient();
  const [amount, setAmount] = useState("2000");
  const [method, setMethod] = useState("CRYPTO");
  const [destination, setDestination] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [stripeBusy, setStripeBusy] = useState<string | null>(null);

  const { data: me } = useQuery<Me>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });
  const { data: ledger, refetch: refetchLedger } = useQuery<Ledger>({
    queryKey: ["ledger"],
    queryFn: async () => (await fetch("/api/me/ledger")).json(),
  });
  const { data: payouts, refetch: refetchPayouts } = useQuery<Payouts>({
    queryKey: ["payouts"],
    queryFn: async () => (await fetch("/api/payouts")).json(),
  });

  const user = me?.user;

  async function buyCredits(productId: string) {
    setStripeBusy(productId);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Checkout unavailable");
      window.location.href = json.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setStripeBusy(null);
    }
  }

  const payoutMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountCredits: Number(amount), method, destination }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Payout request failed");
      return json;
    },
    onSuccess: () => {
      setSuccess("Withdrawal requested. The admin will review and pay it out.");
      setError(null);
      refetchLedger();
      refetchPayouts();
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e: Error) => {
      setError(e.message);
      setSuccess(null);
    },
  });

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center">
        <h1 className="text-2xl font-bold">Wallet</h1>
        <p className="mt-3 text-[var(--muted)] text-sm">Sign in to manage your credits.</p>
        <a href="/sign-in" className="mt-6 inline-block">
          <Button>Sign in</Button>
        </a>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-extrabold">Wallet</h1>
      <div className="mt-6 grid sm:grid-cols-3 gap-4">
        <Stat label="Credit balance" value={money(user.creditBalance)} />
        <Stat label="Total deposited" value={money(user.totalDeposited)} />
        <Stat label="Total won" value={money(user.totalWon)} />
      </div>

      <div className="mt-8 grid lg:grid-cols-2 gap-6">
        <Card>
          <h2 className="text-lg font-bold">Buy credits</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Secure card checkout via Stripe. Credits are added instantly after payment.
          </p>
          <div className="mt-4 flex flex-col gap-3">
            {CREDIT_PACKS.map((p) => (
              <Button
                key={p.id}
                variant="ghost"
                onClick={() => buyCredits(p.id)}
                disabled={stripeBusy !== null}
                className="justify-between"
              >
                <span>{p.label}</span>
                <span>{stripeBusy === p.id ? "..." : "Buy"}</span>
              </Button>
            ))}
          </div>
          <Alert error={error} success={success} />
        </Card>

        <Card>
          <h2 className="text-lg font-bold">Withdraw winnings</h2>
          <div className="mt-4 flex flex-col gap-3">
            <div>
              <label className="label">Amount (credits)</label>
              <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} min={1000} />
              <p className="text-xs text-[var(--muted)] mt-1">Minimum $10.00</p>
            </div>
            <div>
              <label className="label">Method</label>
              <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="CRYPTO">Crypto (Base wallet)</option>
                <option value="BANK">Bank transfer</option>
                <option value="STRIPE">Stripe</option>
              </Select>
            </div>
            <div>
              <label className="label">Destination</label>
              <Input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="0x... or bank details" />
            </div>
            <Button onClick={() => payoutMutation.mutate()} disabled={payoutMutation.isPending || !destination}>
              {payoutMutation.isPending ? "Requesting..." : "Request withdrawal"}
            </Button>
          </div>

          <div className="mt-6">
            <h3 className="font-semibold text-sm">My withdrawal requests</h3>
            <div className="mt-2 flex flex-col gap-2 max-h-40 overflow-y-auto panel-scroll">
              {payouts?.myPayouts?.length ? (
                payouts.myPayouts.map((p) => (
                  <div key={p.id} className="flex justify-between text-sm border-b border-[var(--border-soft)] pb-2">
                    <span>{money(p.amountCredits)} - {p.method}</span>
                    <span className="text-[var(--muted)] text-xs">{p.status}</span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[var(--muted)]">No requests yet.</p>
              )}
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <h2 className="text-lg font-bold">Transaction history</h2>
        <div className="mt-4 max-h-72 overflow-y-auto panel-scroll">
          {ledger?.entries?.length ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Type</th>
                  <th>Detail</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {ledger.entries.map((e) => (
                  <tr key={e.id}>
                    <td className="text-xs text-[var(--muted)]">{new Date(e.createdAt).toLocaleString()}</td>
                    <td className="text-xs">{e.type}</td>
                    <td className="text-xs text-[var(--muted)]">{e.description ?? ""}</td>
                    <td className={e.amountCredits >= 0 ? "text-[var(--success)] font-semibold" : "text-[var(--danger)] font-semibold"}>
                      {e.amountCredits >= 0 ? "+" : ""}
                      {money(e.amountCredits)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-[var(--muted)]">No transactions yet - join a game to get started.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
