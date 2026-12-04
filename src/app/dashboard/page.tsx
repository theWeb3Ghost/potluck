"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { DashboardShell, type OrgLite } from "@/components/dashboard-shell";
import { Card, Stat, money, TYPE_LABEL, Button } from "@/components/ui";

type OrgGame = {
  id: string;
  code: string;
  title: string;
  type: string;
  status: string;
  totalPotCredits: number;
  entriesCount: number;
};

export default function DashboardPage() {
  return (
    <DashboardShell>
      {(org: OrgLite | null) => <OrgOverview org={org} />}
    </DashboardShell>
  );
}

function OrgOverview({ org }: { org: OrgLite | null }) {
  const { data } = useQuery<{ games: OrgGame[] }>({
    queryKey: ["org-games", org?.id],
    queryFn: async () => (await fetch(`/api/orgs/${org!.id}/games`)).json(),
    enabled: Boolean(org),
    refetchInterval: 10000,
  });

  const games = data?.games ?? [];
  const open = games.filter((g) => g.status === "OPEN");
  const totalPot = open.reduce((s, g) => s + g.totalPotCredits, 0);

  return (
    <>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Open games" value={open.length} sub="concurrent now" />
        <Stat label="Total in play" value={money(totalPot)} sub="across open pots" />
        <Stat label="Venue earnings" value={money(org?.creditBalance ?? 0)} sub="withdrawable" />
        <Stat label="Plan" value={org?.plan ?? "FREE"} sub={org?.plan === "FREE" ? "3 games max - upgrade for unlimited" : "unlimited games"} />
      </div>

      {org?.plan === "FREE" && (
        <Card className="mt-6 bg-[rgba(242,181,61,0.05)] border-[var(--gold)]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold">Go Venue Pro</p>
              <p className="text-sm text-[var(--muted)] mt-1">
                Unlimited games, 3% rake instead of 5%, custom venue page. $49/month.
              </p>
            </div>
            <Link href="/dashboard/settings">
              <Button variant="gold">Upgrade</Button>
            </Link>
          </div>
        </Card>
      )}

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-bold">Your games</h2>
        <Link href="/dashboard/games" className="text-sm text-[var(--gold)] underline">
          Manage all
        </Link>
      </div>
      <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {open.slice(0, 6).map((g) => (
          <Link key={g.id} href={`/dashboard/games/${g.id}`}>
            <Card className="h-full hover:border-[var(--gold)] cursor-pointer transition-colors">
              <div className="flex justify-between">
                <span className="badge badge-open">Open</span>
                <span className="text-xs text-[var(--muted)]">{TYPE_LABEL[g.type]}</span>
              </div>
              <p className="mt-2 font-bold">{g.title}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {money(g.totalPotCredits)} pot - {g.entriesCount} players
              </p>
            </Card>
          </Link>
        ))}
        {open.length === 0 && (
          <Card className="sm:col-span-2 lg:col-span-3 text-center">
            <p className="text-[var(--muted)] text-sm">No open games. Create one in 60 seconds.</p>
            <Link href="/dashboard/games/new" className="mt-4 inline-block">
              <Button>Create game</Button>
            </Link>
          </Card>
        )}
      </div>
    </>
  );
}
