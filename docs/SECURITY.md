# SECURITY.md - threat model and defenses

This document lists every realistic attack vector against a raffle/betting
platform and how PotLuck defends each one. Review it before going live and
re-read it whenever you change auth or money code.

## 1. Money integrity (the #1 target)

| Threat | Defense |
|--------|---------|
| Client sends fake amounts | Every amount is computed server-side from DB state (`fees.ts`). The client only sends which game and which option. |
| Race conditions on joins (double-spend one balance) | Balance check + decrement + entry creation happen inside ONE `prisma.$transaction` with a fresh row read. |
| Rounding drift over thousands of draws | All money is integer cents; fee splits use floor division; remainders always go to players, never to the platform. |
| Double-crediting Stripe top-ups | `LedgerEntry.refId` (unique index) stores the Stripe session id; replayed webhooks are no-ops. |
| Stripe webhook forgery | `constructEvent` signature verification with `STRIPE_WEBHOOK_SECRET` is mandatory; unsigned payloads are rejected. |
| Payout double-spending | Withdrawals freeze the balance immediately in a transaction; refunds on rejection restore exactly the frozen amount. Venue payouts decrement only when marked PAID. |
| Admin grabbing funds silently | Every admin mutation writes an `AuditLog` row with actor, IP and metadata; the audit page is append-only and timestamped. |

## 2. Provably fair draws (rigging attempts)

Off-chain draws:
- At game creation the server generates `serverSeed`, publishes only
  `sha256(serverSeed)` and stores the seed AES-256-GCM encrypted with a key
  derived from `AUTH_SECRET`.
- At draw time, winners come from `HMAC-SHA256(serverSeed, clientSeed:nonce:ticket)`
  driving a Fisher-Yates shuffle over all ticket ids.
- The plaintext seed, hash, client seed and full shuffle permutation are stored
  in `Game.drawResult` and exposed on the completed game page - anyone can
  recompute the winner list.
- The venue cannot pick winners: the seed is committed before entries close.
- The platform cannot rig: the seed is revealed in the same row the players can
  verify against the commitment hash published at open time.

On-chain draws:
- Randomness comes from Chainlink VRF v2+ - neither venue, platform, nor
  miners can bias it.
- `RaffleV2` enforces `feeBps <= 2000` in code, so the platform can never
  silently raise the on-chain rake above 20%.

## 3. Authentication attacks

| Threat | Defense |
|--------|---------|
| Password cracking | bcrypt with cost 10; password minimum 10 chars; sign-in rate limited to 10 attempts / 5 min per IP. |
| Session theft | JWT sessions signed with `AUTH_SECRET`; HSTS + Secure cookies; `SameSite` default enforced by Auth.js. |
| Suspended users sneaking back | Role and status are re-checked against the DB at sign-in, in every API guard, and again in the admin layout. |
| OAuth account hijack of admin | Admin role is granted ONLY by env email list, first-account bootstrap, or explicit admin action - OAuth alone never elevates role. |
| Wallet login forgery | SIWE messages require a one-time nonce (Redis, 10 min TTL, consumed exactly once), domain binding, and cryptographic signature verification via `viem`. |
| Privilege escalation via API | `canManageOrg` re-checks membership per request; admin endpoints double-check role from the DB, not the token. |

## 4. Application-layer attacks

| Threat | Defense |
|--------|---------|
| Brute force / scraping / DoS | Fixed-window rate limits per IP per bucket on every mutating route (Redis-backed). |
| CSRF | Every non-GET API call validates the `Origin` header against allowlisted hosts. |
| XSS | React escaping everywhere; strict CSP without `unsafe-eval` except wallet SDK needs; no `dangerouslySetInnerHTML` in the codebase. |
| Clickjacking | `X-Frame-Options: DENY` + `frame-ancestors 'none'`. |
| SQL injection | Prisma parameterized queries only; no raw string SQL. |
| NoSQL injection | Mongoose schemas with fixed types; no user-controlled `$where` or operators. |
| Input abuse | Zod schemas with hard length/enum bounds on every route; unknown fields are dropped. |
| Secrets leakage | `.env*` is gitignored (except `.env.example`); deploy keys use a burner wallet; webhook secrets never reach the client. |
| Click-fraud / bot joins | Rate limits + entry-per-tx hash uniqueness for on-chain; per-user join limits can be added per game (`maxEntries`). |

## 5. Smart contract attack surface

- Checks-effects-interactions everywhere; VRF callback guarded by the state
  machine (cannot be re-entered during CALCULATING).
- Pull-payment fallback: if a winner (a malicious contract) rejects the payout,
  the prize is parked as a pending claim instead of bricking the round or
  stranding the pot.
- Only the VRF Coordinator can call `fulfillRandomWords` (enforced by
  VRFConsumerBaseV2Plus).
- Factory controls are owner-gated; deployers are allowlisted per venue wallet.
- Fee wallet rotation and pause are explicit, event-emitted admin actions.

## 6. Operational security (your habits)

1. NEVER share private keys with anyone, including support. The deploy key
   should be a burner wallet holding only gas.
2. `AUTH_SECRET` never rotates casually; store it in a password manager.
3. Review the payout queue daily and the audit log weekly.
4. Use separate Stripe keys for test/live; enable 2FA on Stripe, Vercel,
   GitHub, Atlas, Upstash, Alchemy.
5. Give the `feeWallet` contract address a dedicated treasury wallet.

## 7. Reporting a vulnerability

Publish a `mailto:` security contact once live, and reward responsible
/disclosure - even small bounties signal seriousness to users.
