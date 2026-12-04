import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, canManageOrg, jsonError } from "@/lib/api-auth";
import { gameUpdateSchema } from "@/lib/validation";
import { cancelGame } from "@/lib/game-service";

/** GET /api/games/[id] - full game detail. Public. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const game = await prisma.game.findFirst({
      where: { OR: [{ id }, { code: id.toUpperCase() }] },
      include: {
        org: { select: { id: true, name: true, slug: true, type: true, city: true, country: true, plan: true, logoUrl: true } },
        options: true,
        entries: {
          where: { isWinner: true },
          select: { id: true, userId: true, walletAddress: true, amountCredits: true },
        },
        _count: { select: { entries: true, bets: true } },
      },
    });
    if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

    const isCompleted = game.status === "COMPLETED";
    return NextResponse.json({
      game: {
        id: game.id,
        code: game.code,
        title: game.title,
        description: game.description,
        type: game.type,
        status: game.status,
        entryFeeCredits: game.entryFeeCredits,
        minEntries: game.minEntries,
        maxEntries: game.maxEntries,
        winnersCount: game.winnersCount,
        rakeBps: game.rakeBps,
        venueFeeBps: game.venueFeeBps,
        startsAt: game.startsAt,
        endsAt: game.endsAt,
        settlesAt: game.settlesAt,
        serverSeedHash: game.serverSeedHash,
        clientSeed: game.clientSeed,
        contractAddress: game.contractAddress,
        chainId: game.chainId,
        question: game.question,
        totalPotCredits: game.totalPotCredits,
        payoutCredits: game.payoutCredits,
        rakeCredits: game.rakeCredits,
        venueFeeCredits: game.venueFeeCredits,
        drawResult: isCompleted ? game.drawResult : null, // reveal only after draw
        options: game.options,
        winners: isCompleted ? game.entries : [],
        entriesCount: game._count.entries,
        betsCount: game._count.bets,
        org: game.org,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}

/** PATCH /api/games/[id] - owner updates title/status/seed. */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req, "join");
  if (isResponse(guarded)) return guarded;
  try {
    const { id } = await ctx.params;
    const game = await prisma.game.findUnique({ where: { id } });
    if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

    const ok = await canManageOrg(game.orgId, guarded.userId, guarded.role);
    if (!ok) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

    const parsed = gameUpdateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }
    const data = parsed.data;

    const updated = await prisma.game.update({
      where: { id: game.id },
      data: {
        title: data.title,
        description: data.description,
        status: data.status,
        endsAt: data.endsAt,
        ...(data.clientSeed && game.status === "OPEN" ? { clientSeed: data.clientSeed } : {}),
      },
    });

    if (data.status === "CANCELLED") {
      await cancelGame(game.id, guarded.userId);
    }
    return NextResponse.json({ game: updated });
  } catch (err) {
    return jsonError(err);
  }
}
