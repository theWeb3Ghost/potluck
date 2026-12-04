"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, Card, Input, Alert } from "@/components/ui";
import { WalletSignIn } from "@/components/wallet-connect";

const OAUTH_BUTTONS = [
  { id: "github", label: "Continue with GitHub", enabled: true, emoji: "🐙" },
  { id: "discord", label: "Continue with Discord", enabled: true, emoji: "🎮" },
  { id: "twitter", label: "Continue with X", enabled: true, emoji: "✖️" },
];

export function SignInClient({ configured }: { configured: string[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setBusy(false);
    if (result?.error) {
      setError("Wrong email or password, or the account is suspended.");
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16 w-full">
      <h1 className="text-3xl font-extrabold text-center">Welcome back</h1>
      <p className="text-center text-[var(--muted)] mt-2 text-sm">
        Sign in to run games, join jackpots and manage your venue.
      </p>

      <Card className="mt-8 flex flex-col gap-4">
        {OAUTH_BUTTONS.filter((b) => configured.includes(b.id)).map((b) => (
          <button
            key={b.id}
            className="btn btn-ghost w-full"
            onClick={() => signIn(b.id, { callbackUrl: "/dashboard" })}
            disabled={busy}
          >
            <span>{b.emoji}</span> {b.label}
          </button>
        ))}
        {configured.length === 0 && (
          <p className="text-xs text-[var(--muted)] text-center">
            OAuth providers activate as soon as their API keys are set in the environment.
          </p>
        )}

        <div className="flex items-center gap-3 my-1">
          <div className="h-px flex-1 bg-[var(--border-soft)]" />
          <span className="text-xs text-[var(--muted)]">or email</span>
          <div className="h-px flex-1 bg-[var(--border-soft)]" />
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <Input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
          <Input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
          <Alert error={error} />
          <Button type="submit" disabled={busy}>
            {busy ? "Signing in..." : "Sign in with email"}
          </Button>
        </form>

        <div className="flex items-center gap-3 my-1">
          <div className="h-px flex-1 bg-[var(--border-soft)]" />
          <span className="text-xs text-[var(--muted)]">or wallet</span>
          <div className="h-px flex-1 bg-[var(--border-soft)]" />
        </div>

        <WalletSignIn />
      </Card>

      <p className="text-center text-sm text-[var(--muted)] mt-6">
        New here?{" "}
        <Link href="/sign-up" className="text-[var(--gold)] font-semibold">
          Create an account
        </Link>
      </p>
    </div>
  );
}
