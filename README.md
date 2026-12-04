# PotLuck - Turn any venue into a jackpot

Universal raffle, jackpot pool and prediction betting platform for restaurants,
hotels, betting shops and friend groups. Hosts launch games in minutes, players
join by scanning a QR code with any wallet or email account, and every draw is
provably fair.

Built on **Base** with **Chainlink VRF v2+** for on-chain draws and a published
commit-reveal scheme for off-chain draws.

## What is inside

| Layer | Tech |
|-------|------|
| App | Next.js 15 (App Router), TypeScript, Tailwind CSS 4, React Query |
| Money DB | PostgreSQL + Prisma (users, venues, games, entries, ledger, payouts) |
| Log DB | MongoDB + Mongoose (activity logs, live game events, notifications) |
| Cache / limits | Redis (rate limiting, SIWE nonces, live counters) with in-memory fallback |
| Auth | Email+password, GitHub, Discord, X, and wallet sign-in via SIWE |
| Payments | Stripe (credit packs + Venue Pro subscriptions) and native ETH on Base |
| Contracts | Foundry: `Raffle.sol`, `RaffleV2.sol` (fees + pull payouts), `RaffleFactory.sol` |
| Fairness | Chainlink VRF on-chain; HMAC-SHA256 Fisher-Yates with published commitment off-chain |
| Admin | Full control room: users, venues, games, payout queue, audit log, revenue charts |

## How the business earns

1. **Platform rake**: 5% of every off-chain pot by default (3% for Pro venues),
   taken atomically at draw time and recorded in `PlatformRevenue`.
2. **On-chain rake**: `RaffleV2.fulfillRandomWords` sends `feeBps` of each pot to
   the treasury wallet (capped at 20% by contract code).
3. **Subscriptions**: Venue Pro at $49/month (Stripe) unlocks unlimited games and
   the reduced rake.

## Quick start (local)

```bash
# 1. services (Postgres, Mongo, Redis)
docker compose up -d

# 2. env
cp .env.example .env       # fill DATABASE_URL + AUTH_SECRET at minimum
# local DATABASE_URL: postgresql://potluck:potluck@localhost:5432/potluck

# 3. install + migrate
npm run setup
npx prisma migrate deploy   # or: npx prisma migrate dev (first time)

# 4. run
npm run dev                 # http://localhost:3000
```

The first account you create becomes the platform ADMIN automatically (or list
emails in `ADMIN_EMAILS`).

## Deploy to production

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the full Vercel + Neon +
Upstash + Atlas walkthrough, and [docs/SETUP-CHECKLIST.md](docs/SETUP-CHECKLIST.md)
for the complete list of accounts and keys to collect (fill everything once).

## Contracts (Base)

```bash
npm run contracts:install
npm run contracts:test
npm run contracts:deploy:base-sepolia   # testnet first
npm run contracts:deploy:base           # mainnet when ready
```

Contract details and Chainlink coordinator addresses: [contracts/README.md](contracts/README.md).

## Security model

See [docs/SECURITY.md](docs/SECURITY.md). Highlights:

- Money moves only inside Postgres transactions; balances are integer cents
- Rate limiting on every mutating endpoint (Redis sliding windows)
- CSRF origin checks, strict CSP, HSTS, anti-clickjacking
- bcrypt password hashing, one-time SIWE nonces, signature verification
- Provably fair draws with commitments published before entries close
- Payouts require admin approval; frozen balances prevent double-spends
- Full audit log of every sensitive action, visible in the admin panel

## License

MIT
