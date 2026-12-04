import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, canManageOrg, jsonError } from "@/lib/api-auth";
import { settlePrediction } from "@/lib/game-service";
import { audit } from "@/lib/security";
import { z } from "zod";

const settleSchema = z.object({ winningOptionId: z.string().cuid() });

/** POST /api/games/[id]/settle - owner or admin settles a prediction game. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req, "draw");
  if (isResponse(guarded)) return guarded;
  try {
    const { id } = await ctx.params;
    const game = await prisma.game.findFirst({
      where: { OR: [{ id }, { code: id.toUpperCase() }] },
      include: { options: true },
    });
    if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

    const ok = await canManageOrg(game.orgId, guarded.userId, guarded.role);
    if (!ok) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

    const parsed = settleSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "winningOptionId required" }, { status: 400 });
    }
    const option = game.options.find((o) => o.id === parsed.data.winningOptionId);
    if (!option) return NextResponse.json({ error: "Unknown option" }, { status: 400 });

    const result = await settlePrediction(game.id, option.id, guarded.userId);
    await audit({
      actorId: guarded.userId,
      action: "GAME_SETTLE",
      resource: "game",
      resourceId: game.id,
      ip: guarded.ip,
      meta: { winningOption: option.label },
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
