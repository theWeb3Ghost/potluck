import Link from "next/link";
import { Button, Card } from "@/components/ui";

const FEATURES = [
  {
    icon: "🍀",
    title: "Raffles & lotteries",
    body: "Timer-based draws with provably fair randomness. On-chain pots on Base settle via Chainlink VRF, off-chain pots settle via published seed reveals anyone can verify.",
  },
  {
    icon: "🏆",
    title: "Jackpot pools",
    body: "Split pots between multiple winners. Perfect for table games at restaurants, hotel guest events, and friend groups who want stakes with zero setup.",
  },
  {
    icon: "🎯",
    title: "Prediction bets",
    body: "Venues post a question, players stake credits on options, winners split the pot. Pari-mutuel math is automatic and auditable.",
  },
  {
    icon: "📱",
    title: "Table QR codes",
    body: "Every game gets a printable QR card. Guests scan, sign in with wallet or email, and join in under 30 seconds. No app install.",
  },
  {
    icon: "🔐",
    title: "Provably fair",
    body: "Seed commitments are published when a game opens and revealed at draw time. Rigging is impossible, verification is one click.",
  },
  {
    icon: "💼",
    title: "You earn on every pot",
    body: "A 5% platform rake on off-chain games (3% for Pro venues) plus subscription revenue. Venue operators earn their own cut automatically.",
  },
];

const AUDIENCES = [
  {
    emoji: "🍽️",
    title: "Restaurants & bars",
    text: "Run nightly raffles while guests wait for tables. Boost dwell time and reviews.",
  },
  {
    emoji: "🏨",
    title: "Hotels",
    text: "Guest events and concierge-run prize draws across rooms and floors.",
  },
  {
    emoji: "🏪",
    title: "Betting shops",
    text: "Add digital pools and prediction markets alongside your existing offer.",
  },
  {
    emoji: "👥",
    title: "Friend groups",
    text: "Create a pot in seconds, share the link, winner takes all. No venue needed.",
  },
];

export default function LandingPage() {
  return (
    <div>
      {/* Hero */}
      <section className="hero-glow">
        <div className="max-w-6xl mx-auto px-4 pt-20 pb-24 text-center">
          <span className="badge badge-gold">Built on Base - powered by Chainlink VRF</span>
          <h1 className="mt-6 text-5xl md:text-7xl font-extrabold tracking-tight leading-[1.05]">
            Turn <span className="gradient-text">any venue</span>
            <br />
            into a jackpot
          </h1>
          <p className="mt-6 text-lg text-[var(--muted)] max-w-2xl mx-auto">
            PotLuck is the universal raffle, jackpot and prediction platform. Restaurants,
            hotels, betting shops and friend groups launch games in minutes - players join by
            scanning a QR code with any wallet or email account.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/sign-up">
              <Button className="text-base px-8 py-3">Open your venue - free</Button>
            </Link>
            <Link href="/games">
              <Button variant="ghost" className="text-base px-8 py-3">
                Browse live games
              </Button>
            </Link>
          </div>
          <div className="mt-14 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl mx-auto">
            {[
              ["30s", "to join a game"],
              ["3", "game modes"],
              ["2", "chains: Base + Base Sepolia"],
              ["100%", "provably fair draws"],
            ].map(([v, l]) => (
              <div key={l} className="card p-5">
                <div className="text-2xl font-extrabold text-[var(--gold)]">{v}</div>
                <div className="text-xs text-[var(--muted)] mt-1">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Game modes */}
      <section className="max-w-6xl mx-auto px-4 py-16">
        <h2 className="text-3xl font-bold text-center">One platform, three ways to play</h2>
        <div className="mt-10 grid md:grid-cols-3 gap-5">
          {FEATURES.slice(0, 3).map((f) => (
            <Card key={f.title}>
              <div className="text-3xl">{f.icon}</div>
              <h3 className="mt-4 text-lg font-bold">{f.title}</h3>
              <p className="mt-2 text-sm text-[var(--muted)] leading-relaxed">{f.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Audiences */}
      <section className="max-w-6xl mx-auto px-4 py-10">
        <h2 className="text-3xl font-bold text-center">Made for every kind of host</h2>
        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {AUDIENCES.map((a) => (
            <div key={a.title} className="card p-6">
              <div className="text-2xl">{a.emoji}</div>
              <h3 className="mt-3 font-bold">{a.title}</h3>
              <p className="mt-2 text-sm text-[var(--muted)]">{a.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Why it converts */}
      <section className="max-w-6xl mx-auto px-4 py-16">
        <div className="grid md:grid-cols-2 gap-5">
          {FEATURES.slice(3).map((f) => (
            <div key={f.title} className="card p-6 flex gap-4">
              <div className="text-2xl">{f.icon}</div>
              <div>
                <h3 className="font-bold">{f.title}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">{f.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-6xl mx-auto px-4 pb-24">
        <div className="card p-10 text-center bg-gradient-to-br from-[rgba(124,92,255,0.12)] to-[rgba(242,181,61,0.08)]">
          <h2 className="text-3xl md:text-4xl font-extrabold">
            Your first game can be live in the next 5 minutes
          </h2>
          <p className="mt-4 text-[var(--muted)]">
            Free plan includes 3 concurrent games. No credit card, no code, no hardware.
          </p>
          <div className="mt-8 flex justify-center gap-4">
            <Link href="/sign-up">
              <Button className="px-8 py-3 text-base">Create your venue</Button>
            </Link>
            <Link href="/pricing">
              <Button variant="ghost" className="px-8 py-3 text-base">
                See pricing
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
