import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, canManageOrg, jsonError } from "@/lib/api-auth";
import { drawGame } from "@/lib/game-service";
import { audit } from "@/lib/security";

/** POST /api/games/[id]/draw - owner or admin triggers the provably fair draw. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req, "draw");
  if (isResponse(guarded)) return guarded;
  try {
    const { id } = await ctx.params;
    const game = await prisma.game.findFirst({ where: { OR: [{ id }, { code: id.toUpperCase() }] } });
    if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

    const ok = await canManageOrg(game.orgId, guarded.userId, guarded.role);
    if (!ok) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

    const result = await drawGame(game.id, guarded.userId);
    await audit({
      actorId: guarded.userId,
      action: "GAME_DRAW",
      resource: "game",
      resourceId: game.id,
      ip: guarded.ip,
      meta: { winnerEntryIds: result.winnerEntryIds },
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
