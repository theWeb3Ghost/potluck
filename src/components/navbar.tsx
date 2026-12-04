"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { useState } from "react";
import { Button } from "./ui";

export function Navbar() {
  const { data: session, status } = useSession();
  const [open, setOpen] = useState(false);

  const isAdmin = session?.user?.role === "ADMIN";

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border-soft)] bg-[rgba(7,7,12,0.85)] backdrop-blur">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[var(--gold)] to-[#b07d1a] flex items-center justify-center text-lg">
              🎲
            </span>
            <span className="font-extrabold text-lg tracking-tight">PotLuck</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm text-[var(--muted)]">
            <Link href="/games" className="hover:text-white">
              Games
            </Link>
            <Link href="/pricing" className="hover:text-white">
              Pricing
            </Link>
            {session && (
              <Link href="/dashboard" className="hover:text-white">
                Venue dashboard
              </Link>
            )}
            {session && (
              <Link href="/wallet" className="hover:text-white">
                Wallet
              </Link>
            )}
            {isAdmin && (
              <Link href="/admin" className="hover:text-[var(--gold)]">
                Admin
              </Link>
            )}
          </nav>
        </div>

        <div className="hidden md:flex items-center gap-3">
          {status === "loading" ? null : session ? (
            <>
              <span className="text-sm text-[var(--muted)] max-w-[160px] truncate">
                {session.user?.name ?? session.user?.email}
              </span>
              <Button variant="ghost" onClick={() => signOut({ callbackUrl: "/" })}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link href="/sign-in">
                <Button variant="ghost">Sign in</Button>
              </Link>
              <Link href="/sign-up">
                <Button variant="gold">Get started</Button>
              </Link>
            </>
          )}
        </div>

        <button
          className="md:hidden text-2xl"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle menu"
        >
          ☰
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-[var(--border-soft)] px-4 py-4 flex flex-col gap-3 bg-[var(--background)]">
          <Link href="/games" onClick={() => setOpen(false)}>
            Games
          </Link>
          <Link href="/pricing" onClick={() => setOpen(false)}>
            Pricing
          </Link>
          {session ? (
            <>
              <Link href="/dashboard" onClick={() => setOpen(false)}>
                Venue dashboard
              </Link>
              <Link href="/wallet" onClick={() => setOpen(false)}>
                Wallet
              </Link>
              {isAdmin && (
                <Link href="/admin" onClick={() => setOpen(false)}>
                  Admin
                </Link>
              )}
              <Button variant="ghost" onClick={() => signOut({ callbackUrl: "/" })}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link href="/sign-in" onClick={() => setOpen(false)}>
                Sign in
              </Link>
              <Link href="/sign-up" onClick={() => setOpen(false)}>
                <Button className="w-full">Get started</Button>
              </Link>
            </>
          )}
        </div>
      )}
    </header>
  );
}
