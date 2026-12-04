import { prisma } from "@/lib/prisma";
import { generateServerSeed, drawWinners } from "@/lib/fair";
import { splitPot, clampBps } from "@/lib/fees";
import { encryptSeed, decryptSeed } from "@/lib/security";
import { pushGameEvent, logActivity } from "@/lib/mongo";

/**
 * Game engine: creation, joining, draws and settlements.
 *
 * HARD RULES:
 * - Money mutations only inside prisma.$transaction blocks
 * - Server-side fee math only (fees.ts) - client numbers are never trusted
 * - Off-chain draws are provably fair: commitment published at open time,
 *   seed revealed at draw time
 * - Plan limits enforced server-side (FREE = 3 concurrent open games)
 */

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I, L, O, 0, 1

function gameCode(): string {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

export const PLAN_LIMITS = {
  FREE: { maxOpenGames: 3, label: "Free" },
  PRO: { maxOpenGames: 100, label: "Pro" },
  ENTERPRISE: { maxOpenGames: 1000, label: "Enterprise" },
} as const;

export class GameServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/* ========== Create ========== */

export type CreateGameInput = {
  orgId: string;
  actorId: string;
  title: string;
  description?: string;
  type: "RAFFLE_ONCHAIN" | "RAFFLE_JACKPOT" | "PREDICTION";
  entryFeeCredits: number;
  minEntries: number;
  maxEntries?: number;
  winnersCount: number;
  endsAt?: Date;
  clientSeed?: string;
  contractAddress?: string;
  chainId?: number;
  question?: string;
  options?: string[];
  settlesAt?: Date;
};

export async function createGame(input: CreateGameInput) {
  const org = await prisma.org.findUnique({ where: { id: input.orgId } });
  if (!org) throw new GameServiceError("Venue not found", 404);
  if (org.status !== "ACTIVE") throw new GameServiceError("Venue is not active", 403);

  const limit = PLAN_LIMITS[org.plan].maxOpenGames;
  const openCount = await prisma.game.count({
    where: { orgId: org.id, status: { in: ["OPEN", "DRAWING"] } },
  });
  if (openCount >= limit) {
    throw new GameServiceError(
      `Your ${org.plan} plan allows ${limit} concurrent open games. Upgrade in Venue settings to raise the limit.`,
      402
    );
  }

  if (input.type === "RAFFLE_ONCHAIN" && !input.contractAddress) {
    throw new GameServiceError("On-chain raffles need a deployed RaffleV2 contract address", 400);
  }
  if (input.type === "PREDICTION") {
    if (!input.question || !input.options || input.options.length < 2) {
      throw new GameServiceError("Prediction games need a question and at least 2 options", 400);
    }
    if (!input.settlesAt) throw new GameServiceError("Prediction games need a settle time", 400);
  }

  // Provably fair commitment generated at creation time
  const { seed, hash } = generateServerSeed();

  const game = await prisma.game.create({
    data: {
      code: gameCode(),
      orgId: org.id,
      title: input.title,
      description: input.description,
      type: input.type,
      status: "OPEN",
      entryFeeCredits: input.entryFeeCredits,
      minEntries: input.minEntries,
      maxEntries: input.maxEntries,
      winnersCount: input.winnersCount,
      endsAt: input.endsAt,
      settlesAt: input.settlesAt,
      serverSeed: encryptSeed(seed),
      serverSeedHash: hash,
      clientSeed: input.clientSeed,
      contractAddress: input.contractAddress,
      chainId: input.chainId ?? (input.contractAddress ? 8453 : undefined),
      question: input.question,
      rakeBps: clampBps(org.rakeBps),
      venueFeeBps: clampBps(org.venueFeeBps, 2000),
      options:
        input.type === "PREDICTION"
          ? { create: input.options!.map((label) => ({ label })) }
          : undefined,
    },
    include: { options: true },
  });

  await logActivity({
    userId: input.actorId,
    orgId: org.id,
    gameId: game.id,
    type: "GAME_CREATED",
    message: `${input.type} "${input.title}" opened by venue ${org.name}`,
  });
  await pushGameEvent({ gameId: game.id, type: "OPEN", payload: { title: input.title } });

  return game;
}

/* ========== Join (credits) ========== */

export async function joinGameWithCredits(gameId: string, userId: string, ip?: string) {
  const game = await prisma.game.findUnique({ where: { id: gameId }, include: { org: true } });
  if (!game) throw new GameServiceError("Game not found", 404);
  if (game.status !== "OPEN") throw new GameServiceError("This game is not accepting entries", 409);
  if (game.type === "RAFFLE_ONCHAIN") {
    throw new GameServiceError("On-chain games are joined with a wallet transaction", 400);
  }
  if (game.endsAt && game.endsAt < new Date()) {
    throw new GameServiceError("This game has already ended", 409);
  }
  if (game.maxEntries) {
    const count = await prisma.entry.count({ where: { gameId: game.id } });
    if (count >= game.maxEntries) throw new GameServiceError("This game is full", 409);
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== "ACTIVE") throw new GameServiceError("Account unavailable", 403);
  if (user.creditBalance < game.entryFeeCredits) {
    throw new GameServiceError("Not enough credits. Top up in the Wallet section.", 402);
  }

  // Atomic join: balance check + decrement + pot increment happen together.
  const result = await prisma.$transaction(async (tx) => {
    const fresh = await tx.user.findUnique({ where: { id: userId } });
    if (!fresh || fresh.creditBalance < game.entryFeeCredits) {
      throw new GameServiceError("Not enough credits", 402);
    }

    await tx.user.update({
      where: { id: userId },
      data: { creditBalance: { decrement: game.entryFeeCredits } },
    });

    const entry = await tx.entry.create({
      data: {
        gameId: game.id,
        userId,
        amountCredits: game.entryFeeCredits,
      },
    });

    await tx.game.update({
      where: { id: game.id },
      data: { totalPotCredits: { increment: game.entryFeeCredits } },
    });

    await tx.ledgerEntry.create({
      data: {
        userId,
        gameId: game.id,
        orgId: game.orgId,
        type: "ENTRY_FEE",
        amountCredits: -game.entryFeeCredits,
        description: `Entry to "${game.title}"`,
      },
    });

    return entry;
  });

  await pushGameEvent({
    gameId: game.id,
    type: "ENTRY",
    payload: { entryId: result.id, amount: game.entryFeeCredits },
  });
  await logActivity({
    userId,
    orgId: game.orgId,
    gameId: game.id,
    type: "ENTRY_MADE",
    message: `Joined "${game.title}"`,
    ip,
  });

  return result;
}

/* ========== Join (on-chain tx recording) ========== */

export async function recordOnchainEntry(
  gameId: string,
  userId: string | null,
  walletAddress: string,
  txHash: string
) {
  const game = await prisma.game.findUnique({ where: { id: gameId } });
  if (!game || game.type !== "RAFFLE_ONCHAIN") {
    throw new GameServiceError("Not an on-chain game", 404);
  }

  const dupe = await prisma.ledgerEntry.findUnique({ where: { refId: txHash } });
  if (dupe) throw new GameServiceError("This transaction is already recorded", 409);

  const entry = await prisma.entry.create({
    data: {
      gameId: game.id,
      userId,
      walletAddress: walletAddress.toLowerCase(),
      amountCredits: game.entryFeeCredits,
      txHash,
    },
  });

  await prisma.ledgerEntry.create({
    data: {
      userId,
      gameId: game.id,
      orgId: game.orgId,
      type: "ENTRY_FEE",
      amountCredits: 0, // value moved on-chain; recorded for analytics only
      refId: txHash,
      description: `On-chain entry tx ${txHash.slice(0, 12)}...`,
    },
  });

  await pushGameEvent({
    gameId: game.id,
    type: "TX_CONFIRMED",
    payload: { txHash, wallet: walletAddress },
  });
  return entry;
}

/* ========== Provably fair draw (raffle / jackpot pool) ========== */

export async function drawGame(gameId: string, actorId: string) {
  const game = await prisma.game.findUnique({ where: { id: gameId }, include: { org: true } });
  if (!game) throw new GameServiceError("Game not found", 404);
  if (game.status !== "OPEN") throw new GameServiceError("Game is not open for a draw", 409);
  if (game.type === "PREDICTION") throw new GameServiceError("Use settlement for predictions", 400);
  if (game.type === "RAFFLE_ONCHAIN") {
    throw new GameServiceError(
      "On-chain raffles are drawn by Chainlink VRF + Automation, not by the app",
      400
    );
  }

  const entries = await prisma.entry.findMany({
    where: { gameId: game.id },
    select: { id: true, userId: true, walletAddress: true },
  });
  if (entries.length < game.minEntries) {
    throw new GameServiceError(`Need at least ${game.minEntries} entries to draw`, 409);
  }

  // Reveal the committed seed and run the deterministic shuffle
  const serverSeed = decryptSeed(game.serverSeed!);
  const clientSeed = game.clientSeed || "";
  const nonce = game.nonce;

  const result = drawWinners(
    entries.map((e) => e.id),
    serverSeed,
    clientSeed,
    nonce,
    game.winnersCount
  );

  const fees = splitPot(game.totalPotCredits, game.rakeBps, game.venueFeeBps);
  const winnerEntries = entries.filter((e) => result.winnerTicketIds.includes(e.id));
  const winnerCount = winnerEntries.length || 1;
  const base = Math.floor(fees.payout / winnerCount);
  let remainder = fees.payout - base * winnerCount;

  // Atomic payout: everything or nothing
  await prisma.$transaction(async (tx) => {
    // Mark winners
    await tx.entry.updateMany({
      where: { id: { in: result.winnerTicketIds } },
      data: { isWinner: true },
    });

    for (const w of winnerEntries) {
      const share = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      if (share <= 0) continue;

      if (w.userId) {
        await tx.user.update({
          where: { id: w.userId },
          data: { creditBalance: { increment: share }, totalWon: { increment: share } },
        });
        await tx.ledgerEntry.create({
          data: {
            userId: w.userId,
            gameId: game.id,
            orgId: game.orgId,
            type: "PRIZE_PAYOUT",
            amountCredits: share,
            description: `Prize from "${game.title}"`,
          },
        });
      }
    }

    // Platform rake -> revenue
    if (fees.rake > 0) {
      await tx.ledgerEntry.create({
        data: {
          gameId: game.id,
          orgId: game.orgId,
          type: "RAKE_FEE",
          amountCredits: fees.rake,
          description: `Platform rake ${(game.rakeBps / 100).toFixed(1)}% from "${game.title}"`,
        },
      });
      await tx.platformRevenue.create({
        data: { amountCredits: fees.rake, source: "RAKE", orgId: game.orgId, gameId: game.id },
      });
    }

    // Venue fee -> venue balance
    if (fees.venueFee > 0) {
      await tx.org.update({
        where: { id: game.orgId },
        data: { creditBalance: { increment: fees.venueFee } },
      });
      await tx.ledgerEntry.create({
        data: {
          orgId: game.orgId,
          gameId: game.id,
          type: "VENUE_FEE",
          amountCredits: fees.venueFee,
          description: `Venue earnings from "${game.title}"`,
        },
      });
    }

    await tx.game.update({
      where: { id: game.id },
      data: {
        status: "COMPLETED",
        rakeCredits: fees.rake,
        venueFeeCredits: fees.venueFee,
        payoutCredits: fees.payout,
        winnerUserId: winnerEntries[0]?.userId ?? undefined,
        winnerAddress: winnerEntries[0]?.walletAddress ?? undefined,
        nonce: nonce + 1,
        drawResult: {
          algorithm: result.algorithm,
          serverSeed: result.serverSeed,
          serverSeedHash: result.serverSeedHash,
          clientSeed: result.clientSeed,
          nonce: result.nonce,
          shuffle: result.shuffle,
          winnerTicketIds: result.winnerTicketIds,
        },
      },
    });
  });

  await pushGameEvent({
    gameId: game.id,
    type: "DRAW",
    payload: { winnerIds: result.winnerTicketIds, serverSeedHash: result.serverSeedHash },
  });
  await logActivity({
    userId: actorId,
    orgId: game.orgId,
    gameId: game.id,
    type: "DRAW_EXECUTED",
    message: `Draw executed for "${game.title}"`,
  });

  return {
    winnerEntryIds: result.winnerTicketIds,
    winnerUserIds: winnerEntries.map((w) => w.userId).filter(Boolean),
    fees,
    verification: {
      algorithm: result.algorithm,
      serverSeed: result.serverSeed,
      serverSeedHash: result.serverSeedHash,
      clientSeed: result.clientSeed,
      nonce: result.nonce,
    },
  };
}

/* ========== Prediction bets ========== */

export async function placeBet(gameId: string, userId: string, optionId: string, amountCredits: number, ip?: string) {
  const game = await prisma.game.findUnique({ where: { id: gameId } });
  if (!game || game.type !== "PREDICTION") throw new GameServiceError("Prediction game not found", 404);
  if (game.status !== "OPEN") throw new GameServiceError("Betting is closed for this game", 409);
  if (game.settlesAt && game.settlesAt < new Date()) {
    throw new GameServiceError("Betting window has closed", 409);
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== "ACTIVE") throw new GameServiceError("Account unavailable", 403);
  if (user.creditBalance < amountCredits) {
    throw new GameServiceError("Not enough credits", 402);
  }

  const bet = await prisma.$transaction(async (tx) => {
    const option = await tx.predictionOption.findUnique({ where: { id: optionId } });
    if (!option || option.gameId !== game.id) throw new GameServiceError("Invalid option", 400);

    const fresh = await tx.user.findUnique({ where: { id: userId } });
    if (!fresh || fresh.creditBalance < amountCredits) throw new GameServiceError("Not enough credits", 402);

    await tx.user.update({
      where: { id: userId },
      data: { creditBalance: { decrement: amountCredits } },
    });
    await tx.predictionOption.update({
      where: { id: optionId },
      data: { totalStaked: { increment: amountCredits } },
    });
    await tx.game.update({
      where: { id: game.id },
      data: { totalPotCredits: { increment: amountCredits } },
    });
    const created = await tx.predictionBet.create({
      data: { gameId: game.id, optionId, userId, amountCredits },
    });
    await tx.ledgerEntry.create({
      data: {
        userId,
        gameId: game.id,
        orgId: game.orgId,
        type: "ENTRY_FEE",
        amountCredits: -amountCredits,
        description: `Bet on "${game.title}"`,
      },
    });
    return created;
  });

  await pushGameEvent({
    gameId: game.id,
    type: "BET",
    payload: { betId: bet.id, optionId, amount: amountCredits },
  });
  await logActivity({
    userId,
    orgId: game.orgId,
    gameId: game.id,
    type: "BET_PLACED",
    message: `Bet ${amountCredits} credits on "${game.title}"`,
    ip,
  });
  return bet;
}

/* ========== Prediction settlement ========== */

export async function settlePrediction(gameId: string, winningOptionId: string, actorId: string) {
  const game = await prisma.game.findUnique({ where: { id: gameId }, include: { options: true } });
  if (!game || game.type !== "PREDICTION") throw new GameServiceError("Prediction game not found", 404);
  if (game.status !== "OPEN") throw new GameServiceError("Game is not open", 409);

  const winningOption = game.options.find((o) => o.id === winningOptionId);
  if (!winningOption) throw new GameServiceError("Invalid winning option", 400);

  const bets = await prisma.predictionBet.findMany({ where: { gameId: game.id } });
  if (bets.length === 0) throw new GameServiceError("No bets to settle", 409);

  const fees = splitPot(game.totalPotCredits, game.rakeBps, game.venueFeeBps);
  const winnerPot = winningOption.totalStaked;

  await prisma.$transaction(async (tx) => {
    await tx.predictionOption.update({
      where: { id: winningOption.id },
      data: { isWinner: true },
    });

    for (const bet of bets) {
      if (bet.optionId !== winningOption.id || winnerPot <= 0) continue;
      // Pari-mutuel: winners share the net pot in proportion to their stake
      const share = Math.floor((bet.amountCredits / winnerPot) * fees.payout);
      if (share <= 0) continue;

      await tx.predictionBet.update({ where: { id: bet.id }, data: { payoutCredits: share } });
      await tx.user.update({
        where: { id: bet.userId },
        data: { creditBalance: { increment: share }, totalWon: { increment: share } },
      });
      await tx.ledgerEntry.create({
        data: {
          userId: bet.userId,
          gameId: game.id,
          orgId: game.orgId,
          type: "PRIZE_PAYOUT",
          amountCredits: share,
          description: `Prediction win from "${game.title}"`,
        },
      });
    }

    if (fees.rake > 0) {
      await tx.ledgerEntry.create({
        data: {
          gameId: game.id,
          orgId: game.orgId,
          type: "RAKE_FEE",
          amountCredits: fees.rake,
          description: `Platform rake from "${game.title}"`,
        },
      });
      await tx.platformRevenue.create({
        data: { amountCredits: fees.rake, source: "RAKE", orgId: game.orgId, gameId: game.id },
      });
    }
    if (fees.venueFee > 0) {
      await tx.org.update({
        where: { id: game.orgId },
        data: { creditBalance: { increment: fees.venueFee } },
      });
      await tx.ledgerEntry.create({
        data: {
          orgId: game.orgId,
          gameId: game.id,
          type: "VENUE_FEE",
          amountCredits: fees.venueFee,
          description: `Venue earnings from "${game.title}"`,
        },
      });
    }

    await tx.game.update({
      where: { id: game.id },
      data: {
        status: "COMPLETED",
        rakeCredits: fees.rake,
        venueFeeCredits: fees.venueFee,
        payoutCredits: fees.payout,
        winnerUserId: null,
        drawResult: { winningOptionId, winnerPot, algorithm: "pari-mutuel-proportional" },
      },
    });
  });

  await pushGameEvent({
    gameId: game.id,
    type: "SETTLE",
    payload: { winningOptionId, winningLabel: winningOption.label },
  });
  await logActivity({
    userId: actorId,
    orgId: game.orgId,
    gameId: game.id,
    type: "GAME_SETTLED",
    message: `Settled "${game.title}" with winning option "${winningOption.label}"`,
  });

  return { winningOptionId, fees };
}

/* ========== Cancel with refunds ========== */

export async function cancelGame(gameId: string, actorId: string) {
  const game = await prisma.game.findUnique({ where: { id: gameId } });
  if (!game) throw new GameServiceError("Game not found", 404);
  if (game.status !== "OPEN" && game.status !== "DRAFT") {
    throw new GameServiceError("Only open games can be cancelled", 409);
  }

  await prisma.$transaction(async (tx) => {
    const entries = await tx.entry.findMany({ where: { gameId: game.id, userId: { not: null } } });
    for (const entry of entries) {
      if (!entry.userId) continue;
      await tx.user.update({
        where: { id: entry.userId },
        data: { creditBalance: { increment: entry.amountCredits } },
      });
      await tx.ledgerEntry.create({
        data: {
          userId: entry.userId,
          gameId: game.id,
          orgId: game.orgId,
          type: "REFUND",
          amountCredits: entry.amountCredits,
          description: `Refund for cancelled "${game.title}"`,
        },
      });
    }
    const bets = await tx.predictionBet.findMany({ where: { gameId: game.id } });
    for (const bet of bets) {
      await tx.user.update({
        where: { id: bet.userId },
        data: { creditBalance: { increment: bet.amountCredits } },
      });
      await tx.ledgerEntry.create({
        data: {
          userId: bet.userId,
          gameId: game.id,
          orgId: game.orgId,
          type: "REFUND",
          amountCredits: bet.amountCredits,
          description: `Refund for cancelled "${game.title}"`,
        },
      });
    }
    await tx.game.update({ where: { id: game.id }, data: { status: "CANCELLED" } });
  });

  await logActivity({
    userId: actorId,
    orgId: game.orgId,
    gameId: game.id,
    type: "GAME_CANCELLED",
    message: `Cancelled "${game.title}" with full refunds`,
  });
}
