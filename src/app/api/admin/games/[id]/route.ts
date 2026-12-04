import { NextRequest, NextResponse } from "next/server";
import { guard, isResponse, jsonError } from "@/lib/api-auth";
import { audit } from "@/lib/security";

/** PATCH /api/admin/games/[id] - admins can force-cancel any game (full refunds). */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const { id } = await ctx.params;
    const action = (await req.json().catch(() => ({})))?.action;
    if (action !== "CANCEL") {
      return NextResponse.json({ error: "Supported action: CANCEL" }, { status: 400 });
    }
    const { cancelGame } = await import("@/lib/game-service");
    await cancelGame(id, guarded.userId);
    await audit({
      actorId: guarded.userId,
      action: "ADMIN_GAME_CANCEL",
      resource: "game",
      resourceId: id,
      ip: guarded.ip,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
