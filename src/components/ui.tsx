"use client";

import { clsx } from "clsx";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

/* Lightweight UI kit shared across the app (no external component deps). */

export function Button({
  variant = "gold",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "gold" | "violet" | "ghost" | "danger" }) {
  return <button className={clsx("btn", `btn-${variant}`, className)} {...props} />;
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={clsx("input", className)} {...props} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={clsx("input", className)} {...props} />;
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx("card p-6", className)}>{children}</div>;
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "open" | "completed" | "cancelled" | "neutral" | "gold";
  children: ReactNode;
}) {
  return <span className={clsx("badge", `badge-${tone}`)}>{children}</span>;
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value mt-2">{value}</div>
      {sub ? <div className="text-xs text-[var(--muted)] mt-1">{sub}</div> : null}
    </div>
  );
}

export function Alert({ error, success }: { error?: string | null; success?: string | null }) {
  if (error) return <p className="error-text">{error}</p>;
  if (success) return <p className="success-text">{success}</p>;
  return null;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-[var(--muted)] py-8 justify-center">
      <span className="inline-block w-4 h-4 border-2 border-[var(--border-soft)] border-t-[var(--gold)] rounded-full animate-spin" />
      {label ?? "Loading..."}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="text-center py-16 text-[var(--muted)]">
      <p className="text-lg font-semibold text-[var(--foreground)]">{title}</p>
      {hint ? <p className="text-sm mt-2">{hint}</p> : null}
    </div>
  );
}

export const TYPE_LABEL: Record<string, string> = {
  RAFFLE_ONCHAIN: "On-chain raffle",
  RAFFLE_JACKPOT: "Jackpot pool",
  PREDICTION: "Prediction bets",
};

export const ORG_TYPE_LABEL: Record<string, string> = {
  RESTAURANT: "Restaurant",
  HOTEL: "Hotel",
  BETTING_SHOP: "Betting shop",
  FRIEND_GROUP: "Friend group",
  OTHER: "Venue",
};

export function money(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}
