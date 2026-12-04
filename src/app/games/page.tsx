"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Card, Badge, Spinner, EmptyState, TYPE_LABEL, money, Button } from "@/components/ui";

type GameRow = {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  type: string;
  entryFeeCredits: number;
  totalPotCredits: number;
  winnersCount: number;
  endsAt?: string | null;
  entriesCount: number;
  org: { name: string; slug: string; type: string; city?: string | null };
};

const FILTERS = [
  { key: "", label: "All" },
  { key: "RAFFLE_JACKPOT", label: "Jackpot pools" },
  { key: "RAFFLE_ONCHAIN", label: "On-chain raffles" },
  { key: "PREDICTION", label: "Predictions" },
];

export default function GamesPage() {
  const [type, setType] = useState("");
  const { data, isLoading } = useQuery<{ games: GameRow[] }>({
    queryKey: ["games", type],
    queryFn: async () => {
      const res = await fetch(`/api/games?type=${type}`);
      return res.json();
    },
    refetchInterval: 15000,
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Live games</h1>
          <p className="text-[var(--muted)] mt-1 text-sm">
            Join with credits or your wallet. Winners are chosen provably fair.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setType(f.key)}
              className={
                type === f.key
                  ? "btn btn-violet !py-2 !px-4 !text-xs"
                  : "btn btn-ghost !py-2 !px-4 !text-xs"
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <Spinner />
      ) : !data?.games?.length ? (
        <EmptyState
          title="No open games right now"
          hint="Be the first: open your venue and start a pot for friends or guests."
        />
      ) : (
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.games.map((g) => (
            <Link key={g.id} href={`/games/${g.code}`}>
              <Card className="h-full flex flex-col hover:border-[var(--gold)] transition-colors cursor-pointer">
                <div className="flex justify-between items-start gap-2">
                  <Badge tone="open">Open</Badge>
                  <span className="text-xs text-[var(--muted)]">{TYPE_LABEL[g.type]}</span>
                </div>
                <h3 className="mt-3 font-bold text-lg leading-snug">{g.title}</h3>
                {g.description ? (
                  <p className="mt-1 text-xs text-[var(--muted)] line-clamp-2">{g.description}</p>
                ) : null}
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div className="text-sm font-bold text-[var(--gold)]">
                      {money(g.totalPotCredits)}
                    </div>
                    <div className="text-[10px] text-[var(--muted)] uppercase">Pot</div>
                  </div>
                  <div>
                    <div className="text-sm font-bold">{g.entriesCount}</div>
                    <div className="text-[10px] text-[var(--muted)] uppercase">Players</div>
                  </div>
                  <div>
                    <div className="text-sm font-bold">{money(g.entryFeeCredits)}</div>
                    <div className="text-[10px] text-[var(--muted)] uppercase">Entry</div>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[var(--border-soft)] flex justify-between items-center text-xs text-[var(--muted)]">
                  <span>
                    {g.org.name}
                    {g.org.city ? ` - ${g.org.city}` : ""}
                  </span>
                  <span>#{g.code}</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-14 card p-8 text-center">
        <h2 className="text-xl font-bold">Want to host your own game?</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Restaurants, hotels, betting shops and friend groups all use the same dashboard.
        </p>
        <Link href="/sign-up" className="mt-4 inline-block">
          <Button>Create your venue</Button>
        </Link>
      </div>
    </div>
  );
}
