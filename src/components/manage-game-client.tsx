"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Card, Button, Badge, Alert, Spinner, TYPE_LABEL, money } from "@/components/ui";

type GameDetail = {
  id: string;
  code: string;
  title: string;
  type: string;
  status: string;
  entryFeeCredits: number;
  totalPotCredits: number;
  payoutCredits: number;
  rakeCredits: number;
  venueFeeCredits: number;
  winnersCount: number;
  endsAt?: string | null;
  serverSeedHash?: string | null;
  contractAddress?: string | null;
  question?: string | null;
  drawResult?: Record<string, unknown> | null;
  options?: { id: string; label: string; totalStaked: number; isWinner: boolean }[];
  entriesCount: number;
  org: { id: string; name: string };
};

type EntriesResponse = {
  entries: { id: string; userId?: string | null; user?: { name: string; email: string } | null; amountCredits: number; isWinner: boolean; txHash?: string | null; createdAt: string }[];
};

export default function ManageGameClient({ gameId }: { gameId: string }) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [winningOption, setWinningOption] = useState<string>("");

  const { data, isLoading } = useQuery<{ game: GameDetail }>({
    queryKey: ["game-admin", gameId],
    queryFn: async () => (await fetch(`/api/games/${gameId}`)).json(),
    refetchInterval: 5000,
  });

  const { data: entriesData } = useQuery<EntriesResponse>({
    queryKey: ["game-entries", gameId],
    queryFn: async () => (await fetch(`/api/games/${gameId}/entries`)).json(),
    refetchInterval: 5000,
  });

  const game = data?.game;

  // QR: link straight to the public play page (works for phones scanning at tables)
  useEffect(() => {
    if (!game) return;
    const url = typeof window !== "undefined" ? `${window.location.origin}/games/${game.code}` : "";
    QRCode.toDataURL(url, { width: 300, margin: 2, color: { dark: "#07070c", light: "#ffffff" } })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [game]);

  const drawMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/games/${gameId}/draw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Draw failed");
      return json;
    },
    onSuccess: (json) => {
      setSuccess("Draw complete! Winners credited automatically.");
      setError(null);
      qc.invalidateQueries({ queryKey: ["game-admin", gameId] });
      qc.invalidateQueries({ queryKey: ["game-entries", gameId] });
    },
    onError: (e: Error) => {
      setError(e.message);
      setSuccess(null);
    },
  });

  const settleMutation = useMutation({
    mutationFn: async (optionId: string) => {
      const res = await fetch(`/api/games/${gameId}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ winningOptionId: optionId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Settle failed");
      return json;
    },
    onSuccess: () => {
      setSuccess("Settled! Winners credited automatically.");
      setError(null);
      qc.invalidateQueries({ queryKey: ["game-admin", gameId] });
    },
    onError: (e: Error) => {
      setError(e.message);
      setSuccess(null);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/games/${gameId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Cancel failed");
      return json;
    },
    onSuccess: () => {
      setSuccess("Game cancelled - all entries refunded.");
      qc.invalidateQueries({ queryKey: ["game-admin", gameId] });
    },
    onError: (e: Error) => setError(e.message),
  });

  if (isLoading || !game) return <Spinner label="Loading game..." />;
  const isOpen = game.status === "OPEN";

  return (
    <div className="grid lg:grid-cols-3 gap-6 mt-2">
      {/* Left: info + actions */}
      <div className="lg:col-span-2 flex flex-col gap-6">
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={isOpen ? "open" : game.status === "COMPLETED" ? "completed" : "cancelled"}>
              {game.status}
            </Badge>
            <span className="text-xs text-[var(--muted)]">{TYPE_LABEL[game.type]}</span>
            <span className="text-xs font-mono text-[var(--muted)]">#{game.code}</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold">{game.title}</h1>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div>
              <div className="text-lg font-bold text-[var(--gold)]">{money(game.totalPotCredits)}</div>
              <div className="stat-label">Pot</div>
            </div>
            <div>
              <div className="text-lg font-bold">{game.entriesCount}</div>
              <div className="stat-label">Players</div>
            </div>
            <div>
              <div className="text-lg font-bold">{money(game.rakeCredits)}</div>
              <div className="stat-label">Platform rake</div>
            </div>
            <div>
              <div className="text-lg font-bold">{money(game.venueFeeCredits)}</div>
              <div className="stat-label">Your earnings</div>
            </div>
          </div>

          {isOpen && (
            <div className="mt-6 flex flex-wrap gap-3">
              {game.type !== "PREDICTION" && game.type !== "RAFFLE_ONCHAIN" && (
                <Button
                  onClick={() => drawMutation.mutate()}
                  disabled={drawMutation.isPending || game.entriesCount < 2}
                >
                  {drawMutation.isPending ? "Drawing..." : "🎲 Draw winner now"}
                </Button>
              )}
              {game.type === "PREDICTION" && (
                <div className="w-full flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <label className="label">Winning option</label>
                    <select className="input" value={winningOption} onChange={(e) => setWinningOption(e.target.value)}>
                      <option value="">Select the winning answer...</option>
                      {game.options?.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label} ({money(o.totalStaked)} staked)
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    onClick={() => settleMutation.mutate(winningOption)}
                    disabled={!winningOption || settleMutation.isPending}
                  >
                    {settleMutation.isPending ? "Settling..." : "Settle & pay winners"}
                  </Button>
                </div>
              )}
              <Button variant="danger" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}>
                Cancel game (refund all)
              </Button>
            </div>
          )}
          {game.type !== "PREDICTION" && game.type !== "RAFFLE_ONCHAIN" && isOpen && game.entriesCount < 2 && (
            <p className="mt-2 text-xs text-[var(--muted)]">Need at least 2 entries to draw.</p>
          )}
          {game.type === "RAFFLE_ONCHAIN" && isOpen && (
            <p className="mt-3 text-xs text-[var(--muted)]">
              On-chain raffle: Chainlink Automation + VRF will draw the winner automatically.
              Contract: <span className="font-mono">{game.contractAddress}</span>
            </p>
          )}
          <Alert error={error} success={success} />
        </Card>

        {/* Entries */}
        <Card>
          <h2 className="font-bold">Entries ({entriesData?.entries?.length ?? 0})</h2>
          <div className="mt-3 max-h-[360px] overflow-y-auto panel-scroll">
            {entriesData?.entries?.length ? (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th>Entry</th>
                    <th>When</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {entriesData.entries.map((e) => (
                    <tr key={e.id}>
                      <td>
                        {e.user?.name ??
                          e.user?.email ??
                          (e.txHash ? `${e.txHash.slice(0, 10)}...` : "wallet player")}
                      </td>
                      <td>{money(e.amountCredits)}</td>
                      <td className="text-xs text-[var(--muted)]">
                        {new Date(e.createdAt).toLocaleString()}
                      </td>
                      <td>{e.isWinner ? "🏆 Winner" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-[var(--muted)]">No entries yet. Share the QR card to fill the pot.</p>
            )}
          </div>
        </Card>
      </div>

      {/* Right: QR card */}
      <div className="flex flex-col gap-6">
        <Card className="text-center">
          <h2 className="font-bold">Table QR card</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Print this or show it on a screen. Guests scan and join instantly.
          </p>
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="Game QR code" className="mt-4 mx-auto rounded-xl" width={240} height={240} />
          ) : (
            <Spinner />
          )}
          <p className="mt-3 text-sm font-mono">/games/{game.code}</p>
          {game.serverSeedHash && (
            <p className="mt-3 text-[10px] break-all text-[var(--muted)]">
              fairness commitment: {game.serverSeedHash}
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
