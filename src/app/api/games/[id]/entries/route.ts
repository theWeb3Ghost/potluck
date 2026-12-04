import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, canManageOrg, jsonError } from "@/lib/api-auth";
import { joinGameSchema } from "@/lib/validation";
import { joinGameWithCredits, recordOnchainEntry } from "@/lib/game-service";

/**
 * GET /api/games/[id]/entries - owner/staff entry list for a game.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req);
  if (isResponse(guarded)) return guarded;
  try {
    const { id } = await ctx.params;
    const game = await prisma.game.findFirst({
      where: { OR: [{ id }, { code: id.toUpperCase() }] },
    });
    if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

    const ok = await canManageOrg(game.orgId, guarded.userId, guarded.role);
    if (!ok) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

    const entries = await prisma.entry.findMany({
      where: { gameId: game.id },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
    });

    return NextResponse.json({ entries });
  } catch (err) {
    return jsonError(err);
  }
}

/**
 * POST /api/games/[id]/entries
 * - Off-chain games: join with credits (atomic balance check + entry).
 * - On-chain games: record the wallet transaction hash of enterRaffle().
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req, "join");
  if (isResponse(guarded)) return guarded;
  try {
    const { id } = await ctx.params;

    let body: unknown = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const parsed = joinGameSchema.safeParse(body);

    const gameRow = await prisma.game.findFirst({
      where: { OR: [{ id }, { code: id.toUpperCase() }] },
    });
    if (!gameRow) return NextResponse.json({ error: "Game not found" }, { status: 404 });

    if (gameRow.type === "RAFFLE_ONCHAIN") {
      if (!parsed.success || !parsed.data.txHash || !parsed.data.walletAddress) {
        return NextResponse.json(
          { error: "On-chain entries need txHash and walletAddress" },
          { status: 400 }
        );
      }
      const entry = await recordOnchainEntry(
        gameRow.id,
        guarded.userId,
        parsed.data.walletAddress,
        parsed.data.txHash
      );
      return NextResponse.json({ entry }, { status: 201 });
    }

    const entry = await joinGameWithCredits(gameRow.id, guarded.userId, guarded.ip);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
