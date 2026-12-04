# DEPLOYMENT.md - production walkthrough

Target stack (all free tier friendly):

| Piece | Service | Cost |
|-------|---------|------|
| Web app | Vercel | free Hobby tier |
| Postgres (money) | Neon | free tier |
| Mongo (logs) | Atlas M0 | free tier |
| Redis (limits/nonces) | Upstash | free tier |
| RPC (Base) | Alchemy / QuickNode | free tier |
| Randomness | Chainlink VRF on Base | LINK per request |
| Cards | Stripe | 2.9% + fee per transaction |

## 1. Vercel

1. Import the GitHub repo in Vercel.
2. Set ALL environment variables from `.env.example` (see SETUP-CHECKLIST.md).
3. Deploy. Build command runs `prisma generate && next build` automatically.
4. Add your custom domain in Vercel -> Settings -> Domains, then update
   `NEXTAUTH_URL` and `NEXT_PUBLIC_APP_URL` to the final URL and redeploy.

Scaling notes: Vercel scales automatically. The app uses `output: standalone`
plus `force-dynamic` on all money-touching routes, so no stale caching.

## 2. Database migrations

After the first deploy run locally against the production URL:

```bash
DATABASE_URL="<prod url>" npx prisma migrate deploy
```

`prisma/schema.prisma` is the single source of truth for Postgres. Mongo needs
no migrations (collections are created on first write).

## 3. Contracts on Base

1. Testnet first (`npm run contracts:deploy:base-sepolia`).
2. Create + fund a VRF subscription, add the factory as consumer.
3. Verify with `forge verify-contract` (deploy script passes `--verify`).
4. Set the factory address in the app env only after verification.
5. Mainnet promotion: deploy again with `npm run contracts:deploy:base`,
   create a mainnet VRF subscription, update env, redeploy.

The factory owner is the wallet that deployed it. Keep that key offline
(a hardware wallet via `forge script --ledger` works too). The owner can
pause any raffle and rotate the fee wallet.

## 4. Chainlink Automation (on-chain draws)

1. https://automation.chain.link/base -> Register new Upkeep.
2. Target contract: your deployed raffle address (or automate the factory
   loop with a custom keeper contract later).
3. Gas limit: 300000. Check data: `0x`. Fund with LINK.
4. Automation calls `performUpkeep` when the interval elapses; VRF delivers
   randomness; the winner is paid atomically.

Off-chain games (credits) do not need Automation: the venue draws manually
or a timer-based cron job can be added later using Vercel Cron hitting
`/api/games/[id]/draw` with an API key.

## 5. Webhooks and domains

- Stripe webhook: `https://YOUR-DOMAIN/api/stripe/webhook`
- OAuth callbacks: `https://YOUR-DOMAIN/api/auth/callback/{github|discord|twitter}`
- Health monitor (UptimeRobot etc.): `https://YOUR-DOMAIN/api/health`

## 6. Post-launch housekeeping

- [ ] Make a database backup schedule (Neon point-in-time recovery is on by default)
- [ ] Rotate `AUTH_SECRET` only in an emergency (signs out every user)
- [ ] Review `/admin/payouts` daily - payouts are manual by design at launch
- [ ] Watch `/admin/audit` for unusual patterns
- [ ] Set a LINK balance alarm on the VRF subscription (requests fail when empty)

## 7. Scaling beyond free tiers

| Signal | Upgrade |
|--------|---------|
| Neon storage > 0.5GB or many concurrent writes | Neon Launch plan |
| Redis rate limits > 10k requests/day | Upstash pay-as-you-go |
| Stripe volume grows | negotiated rates + Stripe Connect for venue payouts |
| VRF spend high | batch draws or move more games off-chain (credits) |

## 8. Self-hosting alternative (VPS + Docker)

A `docker-compose.yml` ships in the repo for the databases. To run the app on
a VPS instead of Vercel:

```bash
docker compose up -d                 # postgres + mongo + redis
npm ci && npm run build
npx prisma migrate deploy
npm start                            # port 3000, put nginx/caddy in front
```

The app is stateless; run multiple replicas behind a load balancer if needed.
