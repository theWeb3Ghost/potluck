import { createHash, createHmac, randomBytes } from "crypto";

/**
 * Provably fair draw engine for off-chain games.
 *
 * Flow:
 *  1. When a game opens, the server generates `serverSeed` and publishes
 *     only sha256(serverSeed) as serverSeedHash (commitment).
 *  2. Players (or the venue) can set a `clientSeed` before the draw.
 *  3. At draw time: HMAC_SHA256(serverSeed, `${clientSeed}:${nonce}:${ticketId}`)
 *     produces a deterministic stream that shuffles all tickets
 *     (Fisher-Yates) and selects winners.
 *  4. The plaintext serverSeed is revealed and published with the result,
 *     so any player can recompute the exact shuffle from the commitment
 *     and verify no one cheated.
 *
 * The venue cannot rig the draw (server seed unknown before commit),
 * the platform cannot rig it (commitment published at open time, seeds
 * revealed and auditable after draw).
 */

export function generateServerSeed(): { seed: string; hash: string } {
  const seed = randomBytes(32).toString("hex");
  return { seed, hash: sha256Hex(seed) };
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/**
 * Deterministic Fisher-Yates shuffle seeded by HMAC. Returns the full
 * permutation of ticket indices, then callers pick the first N as winners.
 */
export function seededShuffle(
  ticketIds: string[],
  serverSeed: string,
  clientSeed: string,
  nonce: number
): string[] {
  const arr = [...ticketIds];
  // Fisher-Yates using a deterministic byte stream
  let counter = 0;
  const nextRandom = (): number => {
    const bytes = createHmac("sha256", serverSeed)
      .update(`${clientSeed}:${nonce}:${counter}`)
      .digest();
    counter += 1;
    // interpret 4 bytes as uint32
    return bytes.readUInt32BE(0) / 0x100000000;
  };

  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export type FairDrawResult = {
  winnerTicketIds: string[];
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  shuffle: string[]; // full permutation for verification
  algorithm: "hmac-sha256-fisher-yates";
};

export function drawWinners(
  ticketIds: string[],
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  winnersCount: number
): FairDrawResult {
  const shuffled = seededShuffle(ticketIds, serverSeed, clientSeed, nonce);
  return {
    winnerTicketIds: shuffled.slice(0, Math.min(winnersCount, shuffled.length)),
    serverSeed,
    serverSeedHash: sha256Hex(serverSeed),
    clientSeed,
    nonce,
    shuffle: shuffled,
    algorithm: "hmac-sha256-fisher-yates",
  };
}
