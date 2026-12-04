"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card, Spinner, EmptyState, money, TYPE_LABEL } from "@/components/ui";

type AdminGame = {
  id: string;
  code: string;
  title: string;
  type: string;
  status: string;
  totalPotCredits: number;
  entriesCount: number;
  rakeCredits: number;
  org: { name: string; slug: string; plan: string };
};

const FILTERS = ["", "OPEN", "COMPLETED", "CANCELLED"];

export default function AdminGamesPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const { data, isLoading } = useQuery<{ games: AdminGame[] }>({
    queryKey: ["admin-games", status],
    queryFn: async () => (await fetch(`/api/admin/games?status=${status}`)).json(),
  });

  const cancelMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/games/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CANCEL" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Cancel failed");
      return json;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-games", status] }),
  });

  if (isLoading) return <Spinner />;
  if (!data?.games?.length) return <EmptyState title="No games found" />;

  return (
    <div>
      <div className="flex gap-2">
        {FILTERS.map((f) => (
          <button
            key={f || "all"}
            className={status === f ? "btn btn-violet !py-1.5 !px-3 !text-xs" : "btn btn-ghost !py-1.5 !px-3 !text-xs"}
            onClick={() => setStatus(f)}
          >
            {f || "All"}
          </button>
        ))}
      </div>

      <div className="mt-4 card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Game</th>
              <th>Venue</th>
              <th>Status</th>
              <th>Pot</th>
              <th>Players</th>
              <th>Rake earned</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {data.games.map((g) => (
              <tr key={g.id}>
                <td>
                  <a href={`/games/${g.code}`} className="font-semibold hover:text-[var(--gold)]">
                    {g.title}
                  </a>
                  <div className="text-xs text-[var(--muted)]">
                    {TYPE_LABEL[g.type]} - #{g.code}
                  </div>
                </td>
                <td className="text-xs">
                  {g.org.name}
                  <div className="text-[var(--muted)]">{g.org.plan}</div>
                </td>
                <td>
                  <span
                    className={
                      g.status === "OPEN"
                        ? "badge badge-open"
                        : g.status === "COMPLETED"
                        ? "badge badge-completed"
                        : g.status === "CANCELLED"
                        ? "badge badge-cancelled"
                        : "badge badge-neutral"
                    }
                  >
                    {g.status}
                  </span>
                </td>
                <td>{money(g.totalPotCredits)}</td>
                <td>{g.entriesCount}</td>
                <td>{money(g.rakeCredits)}</td>
                <td>
                  {(g.status === "OPEN" || g.status === "DRAFT") && (
                    <button
                      className="btn btn-danger !py-1 !px-3 !text-xs"
                      onClick={() => cancelMutation.mutate(g.id)}
                    >
                      Force cancel
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="p-4 text-xs text-[var(--muted)]">
          Force cancel refunds every entry and bet automatically from the ledger.
        </div>
      </div>
    </div>
  );
}
