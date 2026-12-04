"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { useState } from "react";
import { Card, Badge, Spinner, Button, Alert, TYPE_LABEL, money } from "@/components/ui";
import RaffleV2Abi from "@/lib/abi.json";

type GameDetail = {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  type: string;
  status: string;
  entryFeeCredits: number;
  minEntries: number;
  winnersCount: number;
  endsAt?: string | null;
  settlesAt?: string | null;
  serverSeedHash?: string | null;
  clientSeed?: string | null;
  contractAddress?: string | null;
  chainId?: number | null;
  question?: string | null;
  totalPotCredits: number;
  payoutCredits: number;
  drawResult: {
    serverSeed?: string;
    serverSeedHash?: string;
    clientSeed?: string;
    nonce?: number;
    winnerTicketIds?: string[];
    winningOptionId?: string;
  } | null;
  options?: { id: string; label: string; totalStaked: number; isWinner: boolean }[];
  winners: { id: string; userId?: string | null; walletAddress?: string | null; amountCredits: number }[];
  entriesCount: number;
  betsCount: number;
  org: { name: string; slug: string; type: string; city?: string | null; country?: string | null };
};

type Me = {
  user: { id: string; creditBalance: number; walletAddress?: string | null } | null;
};

function Countdown({ target }: { target?: string | null }) {
  if (!target) return <span className="text-sm text-[var(--muted)]">Manual draw</span>;
  const ms = new Date(target).getTime() - Date.now();
  if (ms <= 0) return <span className="text-sm text-[var(--gold)] font-semibold">Draw due</span>;
  const h = Math.floor(ms / 3600_000);
  const m = Math.floor((ms % 3600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return (
    <span className="text-sm font-mono text-[var(--gold)]">
      {h > 0 ? `${h}h ` : ""}
      {String(m).padStart(2, "0")}m {String(s).padStart(2, "0")}s
    </span>
  );
}

export default function GamePlayClient({ code }: { code: string }) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [betAmount, setBetAmount] = useState("100");
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);

  const { data: gameData, isLoading } = useQuery<{ game: GameDetail }>({
    queryKey: ["game", code],
    queryFn: async () => (await fetch(`/api/games/${code}`)).json(),
    refetchInterval: 5000,
  });
  const { data: meData } = useQuery<Me>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const game = gameData?.game;
  const user = meData?.user;
  const joined =
    game && user && (game.entriesCount > 0 || game.betsCount > 0) ? false : false; // display only

  const joinMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/games/${game!.id}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not join");
      return data;
    },
    onSuccess: () => {
      setSuccess("You are in! Good luck.");
      setError(null);
      qc.invalidateQueries({ queryKey: ["game", code] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e: Error) => {
      setError(e.message);
      setSuccess(null);
    },
  });

  // On-chain join flow
  const { writeContractAsync } = useWriteContract();
  const { data: receipt, isSuccess: receiptOk } = useWaitForTransactionReceipt({ hash: txHash ?? undefined });

  async function joinOnchain() {
    setError(null);
    setSuccess(null);
    if (!game?.contractAddress) {
      setError("Contract not linked yet.");
      return;
    }
    if (!user?.walletAddress) {
      setError("Connect your wallet at sign-in, or sign in with wallet.");
      return;
    }
    try {
      const hash = await writeContractAsync({
        address: game.contractAddress as `0x${string}`,
        abi: RaffleV2Abi,
        functionName: "enterRaffle",
        value: BigInt(game.entryFeeCredits * 1e6), // entry fee in wei (6-dec USDC-style pricing in credits is illustrative; real fee comes from contract)
        chainId: game.chainId ?? 8453,
      });
      setTxHash(hash);
    } catch (e) {
      setError(e instanceof Error ? e.message.slice(0, 140) : "Transaction failed");
    }
  }

  const recordTxMutation = useMutation({
    mutationFn: async (hash: string) => {
      const res = await fetch(`/api/games/${game!.id}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: hash, walletAddress: user?.walletAddress ?? "" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not record entry");
      return data;
    },
    onSuccess: () => {
      setSuccess("On-chain entry recorded!");
      qc.invalidateQueries({ queryKey: ["game", code] });
    },
    onError: (e: Error) => setError(e.message),
  });

  if (receiptOk && receipt && txHash && !recordTxMutation.isSuccess) {
    recordTxMutation.mutate(txHash);
  }

  const betMutation = useMutation({
    mutationFn: async (optionId: string) => {
      const res = await fetch(`/api/games/${game!.id}/bets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionId, amountCredits: Number(betAmount) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Bet failed");
      return data;
    },
    onSuccess: () => {
      setSuccess("Bet placed!");
      setError(null);
      qc.invalidateQueries({ queryKey: ["game", code] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e: Error) => {
      setError(e.message);
      setSuccess(null);
    },
  });

  if (isLoading || !game) return <Spinner label="Loading game..." />;

  const isOpen = game.status === "OPEN";

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={isOpen ? "open" : game.status === "COMPLETED" ? "completed" : "cancelled"}>
          {game.status}
        </Badge>
        <span className="text-xs text-[var(--muted)]">{TYPE_LABEL[game.type]}</span>
        <span className="text-xs text-[var(--muted)] font-mono">#{game.code}</span>
        {isOpen && game.type !== "PREDICTION" && (
          <span className="ml-auto">
            <Countdown target={game.endsAt} />
          </span>
        )}
        {isOpen && game.type === "PREDICTION" && (
          <span className="ml-auto">
            <Countdown target={game.settlesAt} />
          </span>
        )}
      </div>

      <h1 className="mt-4 text-4xl font-extrabold leading-tight">{game.title}</h1>
      {game.description && <p className="mt-3 text-[var(--muted)]">{game.description}</p>}
      <p className="mt-2 text-sm text-[var(--muted)]">
        Hosted by{" "}
        <a href={`/venue/${game.org.slug}`} className="text-[var(--gold)] underline">
          {game.org.name}
        </a>
        {game.org.city ? ` - ${game.org.city}` : ""}
      </p>

      {/* Prediction question */}
      {game.type === "PREDICTION" && game.question && (
        <Card className="mt-8">
          <h2 className="text-lg font-bold">{game.question}</h2>
          <div className="mt-4 flex flex-col gap-2">
            {game.options?.map((o) => {
              const total = game.options?.reduce((s, x) => s + x.totalStaked, 0) || 1;
              const pct = Math.round((o.totalStaked / total) * 100);
              return (
                <button
                  key={o.id}
                  disabled={!isOpen || !user}
                  onClick={() => setSelectedOption(o.id)}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    selectedOption === o.id
                      ? "border-[var(--gold)] bg-[rgba(242,181,61,0.08)]"
                      : "border-[var(--border-soft)] hover:border-[var(--violet)]"
                  }`}
                >
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">
                      {o.label} {o.isWinner ? "🏆" : ""}
                    </span>
                    <span className="text-[var(--muted)]">
                      {money(o.totalStaked)} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-[var(--surface-2)]">
                    <div
                      className="h-1.5 rounded-full bg-[var(--violet)]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
          {isOpen && user && (
            <div className="mt-4 flex gap-2 items-end">
              <div className="flex-1">
                <label className="label">Bet amount (credits)</label>
                <input
                  className="input"
                  type="number"
                  min={10}
                  max={50000}
                  value={betAmount}
                  onChange={(e) => setBetAmount(e.target.value)}
                />
              </div>
              <Button
                onClick={() => selectedOption && betMutation.mutate(selectedOption)}
                disabled={!selectedOption || betMutation.isPending}
              >
                {betMutation.isPending ? "Placing..." : "Place bet"}
              </Button>
            </div>
          )}
          {isOpen && !user && (
            <p className="mt-4 text-sm text-[var(--muted)]">
              <a href="/sign-in" className="text-[var(--gold)] underline">
                Sign in
              </a>{" "}
              to bet on this game.
            </p>
          )}
        </Card>
      )}

      {/* Raffle / jackpot stats + join */}
      {game.type !== "PREDICTION" && (
        <div className="mt-8 grid sm:grid-cols-4 gap-4">
          <div className="stat-card text-center">
            <div className="stat-value text-[var(--gold)]">{money(game.totalPotCredits)}</div>
            <div className="stat-label mt-1">Pot</div>
          </div>
          <div className="stat-card text-center">
            <div className="stat-value">{game.entriesCount}</div>
            <div className="stat-label mt-1">Players</div>
          </div>
          <div className="stat-card text-center">
            <div className="stat-value">{money(game.entryFeeCredits)}</div>
            <div className="stat-label mt-1">Entry</div>
          </div>
          <div className="stat-card text-center">
            <div className="stat-value">{game.winnersCount}</div>
            <div className="stat-label mt-1">Winner{game.winnersCount > 1 ? "s" : ""}</div>
          </div>
        </div>
      )}

      {game.type !== "PREDICTION" && isOpen && (
        <Card className="mt-6">
          {game.type === "RAFFLE_ONCHAIN" ? (
            <>
              <h3 className="font-bold">Join on-chain</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">
                This pot lives on Base. Entry goes straight to the smart contract - the winner
                is picked by Chainlink VRF and paid automatically.
              </p>
              <Button className="mt-4" onClick={joinOnchain}>
                Enter raffle with wallet
              </Button>
              {txHash && (
                <p className="mt-2 text-xs text-[var(--muted)] break-all">
                  Tx: {txHash} {recordTxMutation.isSuccess ? "- recorded ✓" : "- confirming..."}
                </p>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold">Join with credits</h3>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    Entry costs {money(game.entryFeeCredits)}.
                    {user
                      ? ` Your balance: ${money(user.creditBalance)}.`
                      : " Sign in to join."}
                  </p>
                </div>
                {user ? (
                  <Button onClick={() => joinMutation.mutate()} disabled={joinMutation.isPending}>
                    {joinMutation.isPending ? "Joining..." : "Join now"}
                  </Button>
                ) : (
                  <a href="/sign-in">
                    <Button variant="ghost">Sign in to join</Button>
                  </a>
                )}
              </div>
            </>
          )}
          <Alert error={error} success={success} />
        </Card>
      )}

      {/* Winners + verification */}
      {game.status === "COMPLETED" && (
        <Card className="mt-6">
          <h3 className="font-bold">
            🏆 {game.winnersCount > 1 ? `Winners - ${money(game.payoutCredits)} paid out` : `Winner - ${money(game.payoutCredits)}`}
          </h3>
          <div className="mt-3 flex flex-col gap-1 text-sm">
            {game.winners.length > 0 ? (
              game.winners.map((w, i) => (
                <div key={w.id} className="flex justify-between">
                  <span>#{i + 1} - {w.walletAddress ?? w.userId?.slice(0, 8) ?? "player"}</span>
                  <span className="text-[var(--gold)] font-semibold">
                    {money(w.amountCredits)}
                  </span>
                </div>
              ))
            ) : game.drawResult?.winningOptionId ? (
              <span>
                Winning answer:{" "}
                <b>{game.options?.find((o) => o.id === game.drawResult?.winningOptionId)?.label}</b>
              </span>
            ) : (
              <span className="text-[var(--muted)]">Winner announced by the venue.</span>
            )}
          </div>

          {game.drawResult?.serverSeed && (
            <div className="mt-5 pt-4 border-t border-[var(--border-soft)] text-xs text-[var(--muted)]">
              <p className="font-semibold text-[var(--foreground)]">Fairness proof</p>
              <p className="mt-1">Algorithm: HMAC-SHA256 Fisher-Yates shuffle</p>
              <p className="break-all">Committed hash (was public before draw): {game.drawResult.serverSeedHash}</p>
              <p className="break-all">Revealed server seed: {game.drawResult.serverSeed}</p>
              {game.drawResult.clientSeed ? (
                <p>Client seed: {game.drawResult.clientSeed}</p>
              ) : null}
              <p>Nonce: {game.drawResult.nonce}</p>
              <p className="mt-2 text-[var(--muted)]">
                Anyone can recompute the draw from these values and get the exact winner list.
              </p>
            </div>
          )}
        </Card>
      )}

      {/* Fairness commitment while open */}
      {isOpen && game.serverSeedHash && (
        <Card className="mt-6">
          <p className="text-sm font-semibold">Provably fair commitment</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            The winner will be chosen with a random seed whose SHA-256 hash was published
            BEFORE the draw. The venue cannot change it after entries are in.
          </p>
          <p className="mt-2 text-xs font-mono break-all text-[var(--muted)]">
            sha256 commitment: {game.serverSeedHash}
          </p>
        </Card>
      )}
    </div>
  );
}
