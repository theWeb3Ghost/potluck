/**
 * Fee math. All values are integer basis points (bps), 10_000 = 100%.
 * Hard caps mirror the smart contract (MAX_FEE_BPS = 2_000).
 */

export const BPS_DENOMINATOR = 10_000;
export const MAX_RAKE_BPS = 2_000;
export const MAX_VENUE_FEE_BPS = 2_000;
export const DEFAULT_RAKE_BPS = 500; // 5 percent platform rake
export const DEFAULT_VENUE_FEE_BPS = 300; // 3 percent venue cut
export const FREE_PLAN_RAKE_BPS = 500;
export const PRO_PLAN_RAKE_BPS = 300; // Pro venues get a discount

export type FeeSplit = {
  pot: number;
  rake: number;
  venueFee: number;
  payout: number;
};

/** Split a pot into rake, venue fee and payout. Rounding is floor-based; remainder stays with players. */
export function splitPot(
  potCents: number,
  rakeBps: number,
  venueFeeBps: number
): FeeSplit {
  const rake = Math.floor((potCents * rakeBps) / BPS_DENOMINATOR);
  const venueFee = Math.floor((potCents * venueFeeBps) / BPS_DENOMINATOR);
  const payout = potCents - rake - venueFee;
  return { pot: potCents, rake, venueFee, payout };
}

export function clampBps(value: number, max = MAX_RAKE_BPS): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(Math.floor(value), max);
}

export function formatCredits(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${(abs / 100).toFixed(2)}`;
}

export function bpsToPercent(bps: number): string {
  return `${(bps / 100).toFixed(1)}%`;
}
