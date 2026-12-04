"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, Spinner, Select, EmptyState, money } from "@/components/ui";

type AdminOrg = {
  id: string;
  name: string;
  slug: string;
  type: string;
  plan: string;
  status: string;
  rakeBps: number;
  venueFeeBps: number;
  creditBalance: number;
  owner: { email: string; name?: string | null };
  _count: { games: number; members: number };
  createdAt: string;
};

export default function AdminVenuesPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<{ orgs: AdminOrg[] }>({
    queryKey: ["admin-orgs"],
    queryFn: async () => (await fetch("/api/admin/orgs")).json(),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, string | number> }) => {
      const res = await fetch(`/api/admin/orgs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Update failed");
      return json;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-orgs"] }),
  });

  if (isLoading) return <Spinner />;
  if (!data?.orgs?.length) return <EmptyState title="No venues yet" />;

  return (
    <div className="card overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>Venue</th>
            <th>Owner</th>
            <th>Plan</th>
            <th>Status</th>
            <th>Rake / Venue fee</th>
            <th>Earnings</th>
            <th>Games</th>
          </tr>
        </thead>
        <tbody>
          {data.orgs.map((o) => (
            <tr key={o.id}>
              <td>
                <a href={`/venue/${o.slug}`} className="font-semibold hover:text-[var(--gold)]">
                  {o.name}
                </a>
                <div className="text-xs text-[var(--muted)]">{o.type} - created {new Date(o.createdAt).toLocaleDateString()}</div>
              </td>
              <td className="text-xs">{o.owner.email}</td>
              <td>
                <Select
                  className="!py-1 !text-xs"
                  value={o.plan}
                  onChange={(e) => updateMutation.mutate({ id: o.id, patch: { plan: e.target.value } })}
                >
                  <option value="FREE">FREE</option>
                  <option value="PRO">PRO</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </Select>
              </td>
              <td>
                <Select
                  className="!py-1 !text-xs"
                  value={o.status}
                  onChange={(e) => updateMutation.mutate({ id: o.id, patch: { status: e.target.value } })}
                >
                  <option value="PENDING">PENDING</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </Select>
              </td>
              <td>
                <div className="flex items-center gap-1">
                  <input
                    className="input !py-1 !text-xs !w-16"
                    defaultValue={o.rakeBps}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (v !== o.rakeBps && v >= 0 && v <= 2000) {
                        updateMutation.mutate({ id: o.id, patch: { rakeBps: v } });
                      }
                    }}
                  />
                  <span className="text-xs text-[var(--muted)]">bps rake</span>
                  <input
                    className="input !py-1 !text-xs !w-16 ml-2"
                    defaultValue={o.venueFeeBps}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (v !== o.venueFeeBps && v >= 0 && v <= 2000) {
                        updateMutation.mutate({ id: o.id, patch: { venueFeeBps: v } });
                      }
                    }}
                  />
                  <span className="text-xs text-[var(--muted)]">bps fee</span>
                </div>
              </td>
              <td>{money(o.creditBalance)}</td>
              <td>{o._count.games}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="p-4 text-xs text-[var(--muted)]">
        bps = basis points (500 bps = 5%). Changes apply to new games only - running games keep
        their original fee split. Hard cap: 2000 bps (20%).
      </div>
    </div>
  );
}
