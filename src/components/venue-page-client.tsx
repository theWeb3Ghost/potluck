"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Card, Badge, Spinner, EmptyState, TYPE_LABEL, ORG_TYPE_LABEL, money } from "@/components/ui";

type Venue = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  type: string;
  plan: string;
  city?: string | null;
  country?: string | null;
};

type GameRow = {
  id: string;
  code: string;
  title: string;
  type: string;
  status: string;
  entryFeeCredits: number;
  totalPotCredits: number;
  entriesCount: number;
  winnersCount: number;
};

export default function VenuePageClient({ slug }: { slug: string }) {
  const { data, isLoading, error } = useQuery<{
    venue: Venue;
    games: GameRow[];
  }>({
    queryKey: ["venue", slug],
    queryFn: async () => {
      const res = await fetch(`/api/venues/${slug}`);
      if (!res.ok) throw new Error("Venue not found");
      return res.json();
    },
    refetchInterval: 15000,
  });

  if (isLoading) return <Spinner label="Loading venue..." />;
  if (error || !data) return <EmptyState title="Venue not found" hint="Check the link or code." />;

  const { venue, games } = data;
  const open = games.filter((g) => g.status === "OPEN");
  const past = games.filter((g) => g.status === "COMPLETED").slice(0, 6);

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[var(--violet)] to-[var(--gold)] flex items-center justify-center text-2xl">
          {venue.type === "RESTAURANT" ? "🍽️" : venue.type === "HOTEL" ? "🏨" : venue.type === "BETTING_SHOP" ? "🏪" : "🎲"}
        </div>
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-extrabold">{venue.name}</h1>
            {venue.plan === "PRO" && <Badge tone="gold">Pro</Badge>}
          </div>
          <p className="text-sm text-[var(--muted)] mt-1">
            {ORG_TYPE_LABEL[venue.type]}
            {venue.city ? ` - ${venue.city}` : ""}
            {venue.country ? `, ${venue.country}` : ""}
          </p>
        </div>
      </div>
      {venue.description && <p className="mt-4 text-[var(--muted)]">{venue.description}</p>}

      <h2 className="mt-10 text-xl font-bold">Live now</h2>
      {open.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--muted)]">No open games at the moment - check back soon.</p>
      ) : (
        <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {open.map((g) => (
            <Link key={g.id} href={`/games/${g.code}`}>
              <Card className="h-full hover:border-[var(--gold)] transition-colors cursor-pointer">
                <Badge tone="open">Open</Badge>
                <h3 className="mt-2 font-bold">{g.title}</h3>
                <div className="mt-3 flex justify-between text-xs text-[var(--muted)]">
                  <span>Pot {money(g.totalPotCredits)}</span>
                  <span>Entry {money(g.entryFeeCredits)}</span>
                  <span>{g.entriesCount} in</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {past.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-bold">Recent winners</h2>
          <div className="mt-4 flex flex-col gap-2">
            {past.map((g) => (
              <Link
                key={g.id}
                href={`/games/${g.code}`}
                className="card px-4 py-3 flex justify-between items-center text-sm hover:border-[var(--gold)]"
              >
                <span>
                  {g.title} <span className="text-[var(--muted)]">({TYPE_LABEL[g.type]})</span>
                </span>
                <span className="text-[var(--gold)] font-semibold">
                  {money(g.totalPotCredits)} paid
                </span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
