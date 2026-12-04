"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Card, Button, Input, Select, Alert, ORG_TYPE_LABEL } from "@/components/ui";

export type OrgLite = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  status: string;
  type: string;
  creditBalance?: number;
  myRole?: string;
};

type MeResponse = {
  user: { id: string; name: string; creditBalance: number; role: string } | null;
  orgs: OrgLite[];
};

/** Shared dashboard chrome: org selector, create-org onboarding. */
export function DashboardShell({ children }: { children: (org: OrgLite | null) => ReactNode }) {
  const { data, isLoading, refetch } = useQuery<MeResponse>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/me");
      if (!res.ok) throw new Error("Sign in required");
      return res.json();
    },
  });

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("RESTAURANT");
  const [city, setCity] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);

  if (isLoading) return <div className="py-20 text-center text-[var(--muted)]">Loading dashboard...</div>;
  if (!data?.user) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center">
        <h1 className="text-2xl font-bold">Venue dashboard</h1>
        <p className="mt-3 text-[var(--muted)] text-sm">Sign in to manage your games.</p>
        <Link href="/sign-in" className="mt-6 inline-block">
          <Button>Sign in</Button>
        </Link>
      </div>
    );
  }

  const orgs = data.orgs;
  const active = orgs.find((o) => o.id === activeOrgId) ?? orgs[0] ?? null;

  async function createOrg(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/orgs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type, city: city || undefined, description: description || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not create venue");
      setShowCreate(false);
      setActiveOrgId(json.org.id);
      await refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <div className="flex flex-col sm:flex-row justify-between gap-4 items-start sm:items-center">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-extrabold">Venue dashboard</h1>
          {orgs.length > 0 && (
            <Select
              className="!w-auto !py-2"
              value={active?.id ?? ""}
              onChange={(e) => setActiveOrgId(e.target.value)}
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
        </div>
        <div className="flex gap-3">
          {active && (
            <Link href="/dashboard/games/new">
              <Button>+ New game</Button>
            </Link>
          )}
          <button className="btn btn-ghost" onClick={() => setShowCreate((v) => !v)}>
            {orgs.length === 0 ? "Create your venue" : "+ Another venue"}
          </button>
        </div>
      </div>

      {active && (
        <div className="mt-3 flex flex-wrap gap-3 text-sm text-[var(--muted)]">
          <span className="badge badge-neutral">{ORG_TYPE_LABEL[active.type]}</span>
          <span className="badge badge-gold">{active.plan}</span>
          <span className="badge badge-neutral">{active.status}</span>
          <a href={`/venue/${active.slug}`} className="underline hover:text-white">
            public page: /venue/{active.slug}
          </a>
        </div>
      )}

      {showCreate && (
        <Card className="mt-6 max-w-xl">
          <h2 className="text-lg font-bold">Create a venue</h2>
          <form onSubmit={createOrg} className="mt-4 flex flex-col gap-3">
            <div>
              <label className="label">Venue name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Nkwobi Garden Lounge" />
            </div>
            <div>
              <label className="label">Type</label>
              <Select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="RESTAURANT">Restaurant</option>
                <option value="HOTEL">Hotel</option>
                <option value="BETTING_SHOP">Betting shop</option>
                <option value="FRIEND_GROUP">Friend group</option>
                <option value="OTHER">Other</option>
              </Select>
            </div>
            <div>
              <label className="label">City (optional)</label>
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Lagos" />
            </div>
            <div>
              <label className="label">Description (optional)</label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Nightly jackpot for our guests" />
            </div>
            <Alert error={error} />
            <Button type="submit" disabled={busy || !name}>
              {busy ? "Creating..." : "Create venue"}
            </Button>
          </form>
        </Card>
      )}

      {orgs.length === 0 && !showCreate ? (
        <Card className="mt-8 text-center">
          <p className="text-lg font-semibold">Welcome to PotLuck</p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Create your venue to start running raffles, jackpot pools and prediction games.
            Your first venue activates instantly.
          </p>
          <Button className="mt-5" onClick={() => setShowCreate(true)}>
            Create your venue
          </Button>
        </Card>
      ) : (
        <div className="mt-8">{children(active)}</div>
      )}
    </div>
  );
}
