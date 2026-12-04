"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, Card, Input, Alert } from "@/components/ui";
import { WalletSignIn } from "@/components/wallet-connect";

export function SignUpClient() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not create account");
      setSuccess(true);
      // auto sign-in and go to dashboard
      const result = await signIn("credentials", { email, password, redirect: false });
      if (!result?.error) {
        router.push("/dashboard");
        router.refresh();
        return;
      }
      setBusy(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16 w-full">
      <h1 className="text-3xl font-extrabold text-center">Create your account</h1>
      <p className="text-center text-[var(--muted)] mt-2 text-sm">
        One account works everywhere: join games, run venues, manage a betting operation.
      </p>

      <Card className="mt-8 flex flex-col gap-4">
        {["github", "discord", "twitter"].map((p, i) => {
          const labels = ["GitHub", "Discord", "X"];
          const emojis = ["🐙", "🎮", "✖️"];
          return (
            <button
              key={p}
              className="btn btn-ghost w-full"
              onClick={() => signIn(p, { callbackUrl: "/dashboard" })}
              disabled={busy}
            >
              <span>{emojis[i]}</span> Continue with {labels[i]}
            </button>
          );
        })}

        <div className="flex items-center gap-3 my-1">
          <div className="h-px flex-1 bg-[var(--border-soft)]" />
          <span className="text-xs text-[var(--muted)]">or email</span>
          <div className="h-px flex-1 bg-[var(--border-soft)]" />
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <Input
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={1}
            maxLength={80}
          />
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
            placeholder="Password (10+ characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={10}
            autoComplete="new-password"
          />
          <Alert error={error} success={success ? "Account created! Signing you in..." : undefined} />
          <Button type="submit" disabled={busy}>
            {busy ? "Creating account..." : "Create account"}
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
        Already have an account?{" "}
        <Link href="/sign-in" className="text-[var(--gold)] font-semibold">
          Sign in
        </Link>
      </p>
    </div>
  );
}
