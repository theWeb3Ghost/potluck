# SETUP-CHECKLIST: collect every key ONCE, then paste into `.env`

Total time: about 45 minutes. Every service has a free tier. Work top to
bottom and tick each box. At the end you copy `.env.example` to `.env` and
paste everything in one sitting.

## 0. What you need before starting

- [ ] A GitHub account (you have one - the repo is already pushed)
- [ ] A Vercel account: https://vercel.com/signup (sign in with GitHub)
- [ ] A computer with terminal access

## 1. Core: database + auth secret (5 minutes)

- [ ] **PostgreSQL** (money, users, games): create a free project at
      https://neon.tech -> copy the connection string
      (looks like `postgresql://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require`)
- [ ] **AUTH_SECRET**: run `openssl rand -base64 32` in a terminal and copy the output
- [ ] Your production URL (decide now, e.g. `https://potluck.vercel.app` -
      you can change it later after the first deploy)

## 2. Vercel deploy (10 minutes)

- [ ] Push this repository to GitHub (already done)
- [ ] Vercel -> Add New Project -> Import the repo
- [ ] Framework preset: Next.js (auto-detected)
- [ ] Add the first 4 environment variables now: `DATABASE_URL`,
      `AUTH_SECRET`, `NEXTAUTH_URL` (use the Vercel preview URL for now),
      `NEXT_PUBLIC_APP_URL`
- [ ] Deploy. Your app is live. Admin panel: register first account ->
      it becomes ADMIN automatically.

## 3. OAuth sign-in (15 minutes, all free)

Callback URL for ALL providers is:
`https://YOUR-DOMAIN/api/auth/callback/PROVIDER_NAME`

- [ ] **GitHub**: https://github.com/settings/developers -> New OAuth App
      -> homepage = your domain, callback = `/api/auth/callback/github`
      -> copy Client ID and Client Secret
- [ ] **Discord**: https://discord.com/developers/applications -> New Application
      -> OAuth2 -> Add Redirect (`/api/auth/callback/discord`) -> copy IDs
- [ ] **X (Twitter)**: https://developer.x.com -> create a Project + App
      -> User authentication settings -> OAuth 2.0, Web App, Native App
      -> callback `/api/auth/callback/twitter` -> copy Client ID + Secret
- [ ] Paste the six values into Vercel env vars, redeploy

## 4. Mongo + Redis (5 minutes, both optional but recommended)

- [ ] **MongoDB Atlas**: https://mongodb.com/cloud/atlas -> free M0 cluster
      -> Database Access (create user) -> Network Access (allow 0.0.0.0/0)
      -> copy `mongodb+srv://...` string
- [ ] **Upstash Redis**: https://upstash.com -> free database (Region: close
      to your users) -> copy `redis://default:...` connection string
- [ ] Paste both into Vercel env vars, redeploy

## 5. Stripe (10 minutes)

- [ ] https://dashboard.stripe.com -> Developers -> API keys ->
      copy `sk_live_...` (or `sk_test_...` while testing)
- [ ] Developers -> Webhooks -> Add endpoint:
      URL = `https://YOUR-DOMAIN/api/stripe/webhook`
      events = `checkout.session.completed`, `customer.subscription.deleted`
      -> copy the `whsec_...` signing secret
- [ ] Paste both into Vercel env vars, redeploy
- [ ] Test card for test mode: `4242 4242 4242 4242`, any future expiry, any CVC

## 6. Base network + Chainlink VRF (15 minutes)

- [ ] **RPC endpoint**: https://www.alchemy.com (or quicknode.com) ->
      create app -> Base Mainnet + Base Sepolia -> copy both HTTPS URLs
- [ ] **VRF subscription**: https://vrf.chain.link/base
      -> Connect wallet -> Create subscription -> fund with LINK
      (Base Sepolia LINK: https://faucets.chain.link/base-sepolia)
- [ ] **Deploy contracts** (local terminal, needs a Base wallet key):
      ```bash
      cd contracts
      cp .env.example .env    # PRIVATE_KEY (a fresh burner wallet!), SUBSCRIPTION_ID, FEE_WALLET
      npm run contracts:install
      npm run contracts:test
      npm run contracts:deploy:base-sepolia
      ```
- [ ] In https://vrf.chain.link/base: add the deployed factory address as consumer
- [ ] Copy the factory address into `NEXT_PUBLIC_FACTORY_ADDRESS`,
      subscription id into `NEXT_PUBLIC_VRF_SUBSCRIPTION_ID`,
      RPC urls into `NEXT_PUBLIC_BASE_RPC_URL` and `NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL`
- [ ] (Optional) WalletConnect: https://cloud.reown.com -> project ->
      copy `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`

Note on the deploy key: use a FRESH wallet that only holds gas money.
Never paste an exchange key or a key that touches main funds.

## 7. Admin + final env sync

- [ ] `ADMIN_EMAILS`: your email (the first account also auto-becomes admin)
- [ ] Copy the final `.env.example` contents into Vercel
      (Settings -> Environment Variables) - everything filled, nothing empty
- [ ] Redeploy. Done.

## Local development

```bash
docker compose up -d                    # Postgres + Mongo + Redis
cp .env.example .env                    # local values
npx prisma migrate deploy
npm run dev
```

## Where to check everything works

| Feature | Where | What to expect |
|---------|-------|----------------|
| Landing + browse | `/` and `/games` | public pages load |
| Email sign-in | `/sign-up` | first account = admin |
| GitHub/Discord/X | `/sign-in` | one-click OAuth |
| Wallet sign-in | `/sign-in` | MetaMask popup, then dashboard |
| Venue + game | `/dashboard` | create venue -> create jackpot game -> QR appears |
| Player join | scan QR or `/games/CODE` | join with credits |
| Draw + rake | dashboard game page | winners credited, rake recorded |
| Admin panel | `/admin` | stats, users, venues, payouts, audit |
| Stripe credits | `/wallet` | buy 500 credits ($5 test card) |
| On-chain raffle | dashboard -> new game -> on-chain | needs section 6 complete |
