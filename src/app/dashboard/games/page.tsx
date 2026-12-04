"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { DashboardShell, type OrgLite } from "@/components/dashboard-shell";
import { Card, Badge, EmptyState, TYPE_LABEL, money } from "@/components/ui";

type OrgGame = {
  id: string;
  code: string;
  title: string;
  type: string;
  status: string;
  entryFeeCredits: number;
  totalPotCredits: number;
  rakeCredits: number;
  venueFeeCredits: number;
  payoutCredits: number;
  entriesCount: number;
};

function statusTone(s: string): "open" | "completed" | "cancelled" | "neutral" {
  if (s === "OPEN") return "open";
  if (s === "COMPLETED") return "completed";
  if (s === "CANCELLED") return "cancelled";
  return "neutral";
}

export default function DashboardGamesPage() {
  return (
    <DashboardShell>
      {(org: OrgLite | null) => <GamesList org={org} />}
    </DashboardShell>
  );
}

function GamesList({ org }: { org: OrgLite | null }) {
  const { data } = useQuery<{ games: OrgGame[] }>({
    queryKey: ["org-games", org?.id],
    queryFn: async () => (await fetch(`/api/orgs/${org!.id}/games`)).json(),
    enabled: Boolean(org),
    refetchInterval: 10000,
  });

  const games = data?.games ?? [];
  if (games.length === 0) {
    return (
      <EmptyState
        title="No games yet"
        hint="Create your first raffle, jackpot pool or prediction game."
      />
    );
  }

  return (
    <div className="card overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>Game</th>
            <th>Status</th>
            <th>Pot</th>
            <th>Players</th>
            <th>Rake</th>
            <th>Venue fee</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {games.map((g) => (
            <tr key={g.id}>
              <td>
                <Link href={`/dashboard/games/${g.id}`} className="font-semibold hover:text-[var(--gold)]">
                  {g.title}
                </Link>
                <div className="text-xs text-[var(--muted)]">
                  {TYPE_LABEL[g.type]} - #{g.code}
                </div>
              </td>
              <td>
                <Badge tone={statusTone(g.status)}>{g.status}</Badge>
              </td>
              <td>{money(g.totalPotCredits)}</td>
              <td>{g.entriesCount}</td>
              <td>{money(g.rakeCredits)}</td>
              <td>{money(g.venueFeeCredits)}</td>
              <td>
                <Link href={`/dashboard/games/${g.id}`} className="text-xs text-[var(--gold)] underline">
                  manage
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
