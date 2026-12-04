"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardShell, type OrgLite } from "@/components/dashboard-shell";
import { Card, Button, Input, Select, Alert } from "@/components/ui";

const MODES = [
  {
    key: "RAFFLE_JACKPOT",
    title: "Jackpot raffle (credits)",
    blurb: "Everyone pays the entry fee. When the timer runs out (or you draw manually), one winner takes the pot minus fees.",
    icon: "🍀",
  },
  {
    key: "RAFFLE_ONCHAIN",
    title: "On-chain raffle (Base)",
    blurb: "Pot lives on Base in your own RaffleV2 contract. Winner is drawn by Chainlink VRF. Paste your deployed contract address.",
    icon: "⛓️",
  },
  {
    key: "PREDICTION",
    title: "Prediction bets",
    blurb: "Post a question with options. Players stake credits. Winners split the pot proportionally when you settle.",
    icon: "🎯",
  },
];

export default function NewGamePage() {
  return (
    <DashboardShell>
      {(org: OrgLite | null) => <NewGameForm org={org} />}
    </DashboardShell>
  );
}

function NewGameForm({ org }: { org: OrgLite | null }) {
  const router = useRouter();
  const [type, setType] = useState("RAFFLE_JACKPOT");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [entryFee, setEntryFee] = useState("100");
  const [winnersCount, setWinnersCount] = useState("1");
  const [minEntries, setMinEntries] = useState("2");
  const [maxEntries, setMaxEntries] = useState("");
  const [endsInHours, setEndsInHours] = useState("24");
  const [contractAddress, setContractAddress] = useState("");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState("Option A\nOption B");
  const [clientSeed, setClientSeed] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        orgId: org!.id,
        title,
        description: description || undefined,
        type,
        entryFeeCredits: Number(entryFee),
        minEntries: Number(minEntries),
        winnersCount: Number(winnersCount),
        maxEntries: maxEntries ? Number(maxEntries) : undefined,
        clientSeed: clientSeed || undefined,
      };
      if (type === "RAFFLE_ONCHAIN") {
        body.contractAddress = contractAddress;
      } else if (endsInHours) {
        body.endsAt = new Date(Date.now() + Number(endsInHours) * 3600_000).toISOString();
      }
      if (type === "PREDICTION") {
        body.question = question;
        body.options = options.split("\n").map((s) => s.trim()).filter(Boolean);
        body.settlesAt = new Date(Date.now() + Number(endsInHours || 24) * 3600_000).toISOString();
      }

      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not create game");
      router.push(`/dashboard/games/${json.game.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 grid lg:grid-cols-5 gap-6">
      {/* Mode selection */}
      <div className="lg:col-span-2 flex flex-col gap-3">
        {MODES.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setType(m.key)}
            className={`text-left card p-5 transition-colors ${
              type === m.key ? "border-[var(--gold)] bg-[rgba(242,181,61,0.05)]" : "hover:border-[var(--violet)]"
            }`}
          >
            <div className="text-2xl">{m.icon}</div>
            <div className="mt-2 font-bold">{m.title}</div>
            <p className="mt-1 text-xs text-[var(--muted)] leading-relaxed">{m.blurb}</p>
          </button>
        ))}
      </div>

      {/* Fields */}
      <Card className="lg:col-span-3 h-fit">
        <div className="flex flex-col gap-4">
          <div>
            <label className="label">Title</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              maxLength={80}
              placeholder={
                type === "PREDICTION" ? "Tonight's derby - total goals?" : "Friday night jackpot"
              }
            />
          </div>
          <div>
            <label className="label">Description (optional)</label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              placeholder="Shown on the game page and QR card"
            />
          </div>

          {type === "PREDICTION" ? (
            <>
              <div>
                <label className="label">Question</label>
                <Input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  maxLength={200}
                  placeholder="Who wins tonight's match?"
                />
              </div>
              <div>
                <label className="label">Options (one per line)</label>
                <textarea
                  className="input min-h-[90px]"
                  value={options}
                  onChange={(e) => setOptions(e.target.value)}
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Entry fee (credits)</label>
                  <Input
                    type="number"
                    value={entryFee}
                    onChange={(e) => setEntryFee(e.target.value)}
                    min={0}
                    max={50000}
                  />
                  <p className="text-xs text-[var(--muted)] mt-1">100 credits = $1.00</p>
                </div>
                <div>
                  <label className="label">Winners</label>
                  <Input
                    type="number"
                    value={winnersCount}
                    onChange={(e) => setWinnersCount(e.target.value)}
                    min={1}
                    max={100}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Min entries</label>
                  <Input
                    type="number"
                    value={minEntries}
                    onChange={(e) => setMinEntries(e.target.value)}
                    min={1}
                  />
                </div>
                <div>
                  <label className="label">Max entries (optional)</label>
                  <Input
                    type="number"
                    value={maxEntries}
                    onChange={(e) => setMaxEntries(e.target.value)}
                    min={1}
                    placeholder="unlimited"
                  />
                </div>
              </div>
              {type === "RAFFLE_ONCHAIN" && (
                <div>
                  <label className="label">RaffleV2 contract address (Base)</label>
                  <Input
                    value={contractAddress}
                    onChange={(e) => setContractAddress(e.target.value)}
                    placeholder="0x... (deployed via the factory)"
                    pattern="^0x[a-fA-F0-9]{40}$"
                    required
                  />
                </div>
              )}
            </>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">
                {type === "PREDICTION" ? "Betting window closes in (hours)" : "Draws in (hours)"}
              </label>
              <Select value={endsInHours} onChange={(e) => setEndsInHours(e.target.value)}>
                <option value="1">1 hour</option>
                <option value="6">6 hours</option>
                <option value="24">24 hours</option>
                <option value="72">3 days</option>
                <option value="168">7 days</option>
                <option value="">Manual (draw whenever)</option>
              </Select>
            </div>
            <div>
              <label className="label">Client seed (optional, provably fair)</label>
              <Input
                value={clientSeed}
                onChange={(e) => setClientSeed(e.target.value)}
                maxLength={64}
                placeholder="any word players choose"
              />
            </div>
          </div>

          {type !== "PREDICTION" && Number(winnersCount) > 1 && (
            <p className="text-xs text-[var(--muted)]">
              Jackpot pool: the pot minus fees is split evenly between {winnersCount} winners.
            </p>
          )}
          <p className="text-xs text-[var(--muted)]">
            Fees: platform rake + your venue fee (set by the admin per venue) are deducted
            from the pot at draw time. Winners share the rest.
          </p>

          <Alert error={error} />
          <Button type="submit" disabled={busy || !title}>
            {busy ? "Creating..." : "Launch game"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
