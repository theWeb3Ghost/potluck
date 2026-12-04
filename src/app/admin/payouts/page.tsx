"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Spinner, EmptyState, money } from "@/components/ui";

type AdminPayout = {
  id: string;
  amountCredits: number;
  method: string;
  status: string;
  destination?: string | null;
  note?: string | null;
  createdAt: string;
  user?: { email: string; name?: string | null } | null;
  org?: { name: string; slug: string } | null;
};

const FILTERS = ["PENDING", "APPROVED", "PAID", "REJECTED", ""];

export default function AdminPayoutsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("PENDING");
  const { data, isLoading } = useQuery<{ payouts: AdminPayout[] }>({
    queryKey: ["admin-payouts", status],
    queryFn: async () => (await fetch(`/api/admin/payouts?status=${status}`)).json(),
  });

  const actionMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: string }) => {
      const res = await fetch(`/api/admin/payouts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Action failed");
      return json;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-payouts", status] }),
  });

  if (isLoading) return <Spinner />;
  if (!data?.payouts?.length) return <EmptyState title={`No ${status || ""} payouts`} />;

  return (
    <div>
      <div className="flex gap-2 flex-wrap">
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
              <th>Requested</th>
              <th>Beneficiary</th>
              <th>Amount</th>
              <th>Method / Destination</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.payouts.map((p) => (
              <tr key={p.id}>
                <td className="text-xs text-[var(--muted)]">{new Date(p.createdAt).toLocaleString()}</td>
                <td className="text-xs">
                  {p.org ? `Venue: ${p.org.name}` : p.user?.email ?? "unknown"}
                </td>
                <td className="font-semibold">{money(p.amountCredits)}</td>
                <td className="text-xs">
                  {p.method}
                  <div className="text-[var(--muted)] break-all max-w-[200px]">{p.destination}</div>
                </td>
                <td>
                  <span
                    className={
                      p.status === "PAID"
                        ? "badge badge-open"
                        : p.status === "REJECTED"
                        ? "badge badge-cancelled"
                        : p.status === "APPROVED"
                        ? "badge badge-completed"
                        : "badge badge-gold"
                    }
                  >
                    {p.status}
                  </span>
                </td>
                <td className="space-x-2">
                  {p.status === "PENDING" && (
                    <>
                      <button
                        className="btn btn-ghost !py-1 !px-3 !text-xs"
                        onClick={() => actionMutation.mutate({ id: p.id, action: "APPROVE" })}
                      >
                        Approve
                      </button>
                      <button
                        className="btn btn-danger !py-1 !px-3 !text-xs"
                        onClick={() => actionMutation.mutate({ id: p.id, action: "REJECT" })}
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {p.status === "APPROVED" && (
                    <button
                      className="btn btn-violet !py-1 !px-3 !text-xs"
                      onClick={() => actionMutation.mutate({ id: p.id, action: "MARK_PAID" })}
                    >
                      Mark paid
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="p-4 text-xs text-[var(--muted)]">
          Flow: review the destination, Approve, send the money externally, then Mark paid.
          Rejecting refunds frozen credits back to the user automatically.
        </div>
      </div>
    </div>
  );
}
