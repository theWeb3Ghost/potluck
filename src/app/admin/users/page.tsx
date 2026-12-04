"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card, Spinner, Select, money, EmptyState } from "@/components/ui";

type AdminUser = {
  id: string;
  email: string;
  name?: string | null;
  role: string;
  status: string;
  creditBalance: number;
  totalDeposited: number;
  totalWon: number;
  walletAddress?: string | null;
  createdAt: string;
};

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery<{ users: AdminUser[] }>({
    queryKey: ["admin-users", search],
    queryFn: async () => (await fetch(`/api/admin/users?q=${encodeURIComponent(search)}`)).json(),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, string> }) => {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Update failed");
      return json;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-users", search] }),
  });

  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q);
        }}
      >
        <input
          className="input flex-1"
          placeholder="Search by email, name or wallet address..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button className="btn btn-ghost" type="submit">
          Search
        </button>
      </form>

      {isLoading ? (
        <Spinner />
      ) : !data?.users?.length ? (
        <EmptyState title="No users found" />
      ) : (
        <div className="mt-6 card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Balance</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="font-semibold">{u.name ?? u.email}</div>
                    <div className="text-xs text-[var(--muted)]">
                      {u.email}
                      {u.walletAddress ? ` - ${u.walletAddress.slice(0, 10)}...` : ""}
                    </div>
                  </td>
                  <td>{money(u.creditBalance)}</td>
                  <td>
                    <Select
                      className="!py-1 !text-xs"
                      value={u.role}
                      onChange={(e) =>
                        updateMutation.mutate({ id: u.id, patch: { role: e.target.value } })
                      }
                    >
                      <option value="USER">USER</option>
                      <option value="VENUE_OWNER">VENUE_OWNER</option>
                      <option value="ADMIN">ADMIN</option>
                    </Select>
                  </td>
                  <td>
                    <span
                      className={
                        u.status === "ACTIVE"
                          ? "badge badge-open"
                          : u.status === "BANNED"
                          ? "badge badge-cancelled"
                          : "badge badge-neutral"
                      }
                    >
                      {u.status}
                    </span>
                  </td>
                  <td>
                    {u.status === "ACTIVE" ? (
                      <button
                        className="btn btn-danger !py-1 !px-3 !text-xs"
                        onClick={() =>
                          updateMutation.mutate({ id: u.id, patch: { status: "SUSPENDED" } })
                        }
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        className="btn btn-ghost !py-1 !px-3 !text-xs"
                        onClick={() =>
                          updateMutation.mutate({ id: u.id, patch: { status: "ACTIVE" } })
                        }
                      >
                        Reinstate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
