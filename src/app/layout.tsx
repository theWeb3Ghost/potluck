import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { Navbar } from "@/components/navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PotLuck - Turn any venue into a jackpot",
  description:
    "Universal raffle, jackpot and prediction platform for restaurants, hotels, betting shops and friend groups. Provably fair, on-chain on Base.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          <Navbar />
          <main className="flex-1 w-full">{children}</main>
          <footer className="border-t border-[var(--border-soft)] mt-16">
            <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col sm:flex-row justify-between gap-4 text-sm text-[var(--muted)]">
              <div>
                <span className="font-bold text-[var(--gold)]">PotLuck</span> - every table is a
                jackpot
              </div>
              <div className="flex gap-6">
                <a href="/games" className="hover:text-white">
                  Browse games
                </a>
                <a href="/pricing" className="hover:text-white">
                  Pricing
                </a>
                <a href="/dashboard" className="hover:text-white">
                  For venues
                </a>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
