import Link from "next/link";
import { Button, Card } from "@/components/ui";

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    rake: "5% platform rake per pot",
    features: [
      "3 concurrent open games",
      "All 3 game modes",
      "QR table cards",
      "Provably fair draws",
      "Email + wallet sign-in for players",
    ],
    cta: "Start free",
    highlight: false,
  },
  {
    name: "Venue Pro",
    price: "$49",
    period: "per venue / month",
    rake: "3% platform rake per pot",
    features: [
      "Unlimited concurrent games",
      "Reduced 3% rake (you keep more)",
      "Custom venue page and branding colors",
      "Priority support",
      "On-chain raffle deployment assistant",
    ],
    cta: "Upgrade in dashboard",
    highlight: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "for chains & groups",
    rake: "Negotiated rake",
    features: [
      "Multi-venue management for hotel groups and betting chains",
      "White-label option",
      "Dedicated support and onboarding",
      "Custom contract features and payout rails",
    ],
    cta: "Contact support",
    highlight: false,
  },
];

export default function PricingPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <div className="text-center max-w-2xl mx-auto">
        <h1 className="text-4xl font-extrabold">Simple pricing that scales with you</h1>
        <p className="mt-4 text-[var(--muted)]">
          Hosts pay nothing to start. The platform earns a small rake from every pot - so we
          only earn when your games actually run. Credits for players are bought via Stripe or
          won in games.
        </p>
      </div>

      <div className="mt-12 grid md:grid-cols-3 gap-6">
        {PLANS.map((p) => (
          <Card
            key={p.name}
            className={
              p.highlight
                ? "border-[var(--gold)] bg-[rgba(242,181,61,0.05)] flex flex-col"
                : "flex flex-col"
            }
          >
            {p.highlight && <span className="badge badge-gold mb-3">Most popular</span>}
            <h2 className="text-xl font-bold">{p.name}</h2>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold">{p.price}</span>
              <span className="text-sm text-[var(--muted)]">/ {p.period}</span>
            </div>
            <p className="mt-2 text-sm text-[var(--gold)] font-semibold">{p.rake}</p>
            <ul className="mt-5 flex-1 flex flex-col gap-2 text-sm text-[var(--muted)]">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <span className="text-[var(--success)]">✓</span> {f}
                </li>
              ))}
            </ul>
            <Link href={p.name === "Enterprise" ? "/sign-up" : "/sign-up"} className="mt-6">
              <Button variant={p.highlight ? "gold" : "ghost"} className="w-full">
                {p.cta}
              </Button>
            </Link>
          </Card>
        ))}
      </div>

      <div className="mt-14 card p-8">
        <h2 className="text-xl font-bold">How the money flows</h2>
        <div className="mt-6 grid md:grid-cols-4 gap-6 text-sm">
          <div>
            <div className="stat-label">1. Player joins</div>
            <p className="mt-2 text-[var(--muted)]">
              Via credits (Stripe card) or on-chain ETH on Base for on-chain raffles.
            </p>
          </div>
          <div>
            <div className="stat-label">2. Pot accumulates</div>
            <p className="mt-2 text-[var(--muted)]">
              Every entry lands in an atomic ledger - no floating point, no double spends.
            </p>
          </div>
          <div>
            <div className="stat-label">3. Provably fair draw</div>
            <p className="mt-2 text-[var(--muted)]">
              VRF on-chain or committed seed reveal off-chain. Anyone can verify.
            </p>
          </div>
          <div>
            <div className="stat-label">4. Automatic split</div>
            <p className="mt-2 text-[var(--muted)]">
              Winners get the pot minus rake and venue fee. You earn the rake, venues earn
              theirs.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
