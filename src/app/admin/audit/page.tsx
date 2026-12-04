"use client";

import { useQuery } from "@tanstack/react-query";
import { Spinner, EmptyState } from "@/components/ui";

type AuditEntry = {
  id: string;
  action: string;
  resource: string;
  resourceId?: string | null;
  ip?: string | null;
  meta?: Record<string, unknown> | null;
  createdAt: string;
  actor?: { email: string; name?: string | null } | null;
};

export default function AdminAuditPage() {
  const { data, isLoading } = useQuery<{ logs: AuditEntry[] }>({
    queryKey: ["admin-audit"],
    queryFn: async () => (await fetch("/api/admin/audit")).json(),
    refetchInterval: 15000,
  });

  if (isLoading) return <Spinner />;
  if (!data?.logs?.length) return <EmptyState title="No audit entries yet" />;

  return (
    <div className="card overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>When</th>
            <th>Actor</th>
            <th>Action</th>
            <th>Resource</th>
            <th>IP</th>
            <th>Meta</th>
          </tr>
        </thead>
        <tbody>
          {data.logs.map((l) => (
            <tr key={l.id}>
              <td className="text-xs text-[var(--muted)] whitespace-nowrap">
                {new Date(l.createdAt).toLocaleString()}
              </td>
              <td className="text-xs">{l.actor?.email ?? "system"}</td>
              <td>
                <span className="badge badge-neutral">{l.action}</span>
              </td>
              <td className="text-xs">
                {l.resource}
                {l.resourceId ? `/${l.resourceId.slice(0, 8)}` : ""}
              </td>
              <td className="text-xs text-[var(--muted)]">{l.ip ?? "-"}</td>
              <td className="text-xs text-[var(--muted)] max-w-[240px] truncate">
                {l.meta ? JSON.stringify(l.meta) : "-"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
