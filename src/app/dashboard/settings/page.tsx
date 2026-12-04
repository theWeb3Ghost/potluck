"use client";

import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell, type OrgLite } from "@/components/dashboard-shell";
import { Card, Button, Input, Select, Alert, money } from "@/components/ui";

type PayoutRow = {
  id: string;
  amountCredits: number;
  method: string;
  status: string;
  destination?: string | null;
  createdAt: string;
};

export default function VenueSettingsPage() {
  return (
    <DashboardShell>
      {(org: OrgLite | null) => <Settings org={org} />}
    </DashboardShell>
  );
}

function Settings({ org }: { org: OrgLite | null }) {
  const [amount, setAmount] = useState("5000");
  const [method, setMethod] = useState("CRYPTO");
  const [destination, setDestination] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const { data: payoutData, refetch } = useQuery<{ orgPayouts: PayoutRow[] }>({
    queryKey: ["payouts"],
    queryFn: async () => (await fetch("/api/payouts")).json(),
  });

  const upgradeMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: "VENUE_PRO", orgId: org!.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Checkout failed");
      window.location.href = json.url;
    },
    onError: (e: Error) => setError(e.message),
  });

  const payoutMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountCredits: Number(amount),
          method,
          destination,
          orgId: org!.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Payout request failed");
      return json;
    },
    onSuccess: () => {
      setSuccess("Payout requested - the platform admin will process it shortly.");
      setError(null);
      refetch();
    },
    onError: (e: Error) => {
      setError(e.message);
      setSuccess(null);
    },
  });

  return (
    <div className="grid lg:grid-cols-2 gap-6 mt-2">
      <Card>
        <h2 className="text-lg font-bold">Plan and billing</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Current plan: <b className="text-[var(--gold)]">{org?.plan ?? "FREE"}</b>.
          {org?.plan === "FREE"
            ? " Upgrade for unlimited games and a reduced 3% rake."
            : " You enjoy unlimited games and the reduced rake."}
        </p>
        {org?.plan === "FREE" ? (
          <Button
            className="mt-4"
            onClick={() => upgradeMutation.mutate()}
            disabled={upgradeMutation.isPending}
          >
            {upgradeMutation.isPending ? "Opening checkout..." : "Upgrade to Pro - $49/month"}
          </Button>
        ) : (
          <p className="mt-4 text-xs text-[var(--muted)]">
            Manage billing from the Stripe customer portal (email receipts).
          </p>
        )}
        <div className="mt-6 pt-4 border-t border-[var(--border-soft)] text-sm text-[var(--muted)]">
          <p>Venue earnings balance: <b className="text-white">{money(org?.creditBalance ?? 0)}</b></p>
          <p className="mt-1">Your venue fee per pot is set by the platform admin.</p>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-bold">Withdraw venue earnings</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Requests are reviewed by the admin before the transfer is made.
        </p>
        <div className="mt-4 flex flex-col gap-3">
          <div>
            <label className="label">Amount (credits)</label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} min={1000} />
            <p className="text-xs text-[var(--muted)] mt-1">Minimum $10.00 - you have {money(org?.creditBalance ?? 0)}</p>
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
            <label className="label">
              {method === "CRYPTO" ? "Wallet address (0x...)" : "Destination (bank account / email)"}
            </label>
            <Input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder={method === "CRYPTO" ? "0x..." : "Account details"} />
          </div>
          <Alert error={error} success={success} />
          <Button onClick={() => payoutMutation.mutate()} disabled={payoutMutation.isPending || !destination}>
            {payoutMutation.isPending ? "Requesting..." : "Request payout"}
          </Button>
        </div>

        <div className="mt-6">
          <h3 className="font-semibold text-sm">Payout history</h3>
          <div className="mt-2 flex flex-col gap-2 max-h-48 overflow-y-auto panel-scroll">
            {payoutData?.orgPayouts?.length ? (
              payoutData.orgPayouts.map((p) => (
                <div key={p.id} className="flex justify-between text-sm border-b border-[var(--border-soft)] pb-2">
                  <span>
                    {money(p.amountCredits)} - {p.method}
                  </span>
                  <span className="text-[var(--muted)] text-xs">{p.status}</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-[var(--muted)]">No payouts yet.</p>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
