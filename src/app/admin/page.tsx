"use client";

import { useQuery } from "@tanstack/react-query";
import { Stat, Card, Spinner, money } from "@/components/ui";

type Stats = {
  users: number;
  venues: number;
  activeVenues: number;
  gamesOpen: number;
  gamesCompleted: number;
  revenueCredits: number;
  revenueTodayCredits: number;
  volume30dCredits: number;
  volumeTodayCredits: number;
  pendingPayouts: number;
  recentSignups: number;
  revenueSeries: { createdAt: string; amountCredits: number; source: string }[];
};

export default function AdminOverview() {
  const { data, isLoading } = useQuery<Stats>({
    queryKey: ["admin-stats"],
    queryFn: async () => (await fetch("/api/admin/stats")).json(),
    refetchInterval: 15000,
  });

  if (isLoading || !data) return <Spinner />;

  // Simple 14-day revenue sparkline built from raw data
  const days: { day: string; total: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    const total = data.revenueSeries
      .filter((r) => r.createdAt.slice(0, 10) === d)
      .reduce((s, r) => s + r.amountCredits, 0);
    days.push({ day: d, total });
  }
  const max = Math.max(1, ...days.map((d) => d.total));

  return (
    <div className="flex flex-col gap-6">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Your revenue (all time)" value={money(data.revenueCredits)} sub="rake + subscriptions" />
        <Stat label="Revenue today" value={money(data.revenueTodayCredits)} />
        <Stat label="Volume last 24h" value={money(data.volumeTodayCredits)} sub={`30d: ${money(data.volume30dCredits)}`} />
        <Stat label="Pending payouts" value={data.pendingPayouts} sub="need review" />
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Users" value={data.users} sub={`+${data.recentSignups} in 24h`} />
        <Stat label="Venues" value={data.venues} sub={`${data.activeVenues} active`} />
        <Stat label="Open games" value={data.gamesOpen} />
        <Stat label="Completed games" value={data.gamesCompleted} />
      </div>

      <Card>
        <h2 className="font-bold">Revenue - last 14 days</h2>
        <div className="mt-4 flex items-end gap-1 h-32">
          {days.map((d) => (
            <div key={d.day} className="flex-1 flex flex-col items-center gap-1 group">
              <div
                className="w-full rounded-t bg-gradient-to-t from-[var(--violet)] to-[var(--gold)] min-h-[2px]"
                style={{ height: `${(d.total / max) * 100}%` }}
                title={`${d.day}: ${money(d.total)}`}
              />
              <span className="text-[9px] text-[var(--muted)]">{d.day.slice(5)}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">
          Bar height = rake + subscription revenue that day. Hover for exact values.
        </p>
      </Card>

      <Card>
        <h2 className="font-bold">Quick actions</h2>
        <div className="mt-3 grid sm:grid-cols-3 gap-3 text-sm">
          <a href="/admin/payouts" className="card p-4 hover:border-[var(--gold)]">
            Review payout queue ({data.pendingPayouts})
          </a>
          <a href="/admin/venues" className="card p-4 hover:border-[var(--gold)]">
            Approve new venues
          </a>
          <a href="/admin/audit" className="card p-4 hover:border-[var(--gold)]">
            Inspect security audit log
          </a>
        </div>
      </Card>
    </div>
  );
}
