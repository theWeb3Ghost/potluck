import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";

/** GET /api/admin/games?status= - all games across venues. */
export async function GET(req: NextRequest) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const games = await prisma.game.findMany({
      where: status
        ? { status: status as "DRAFT" | "OPEN" | "DRAWING" | "COMPLETED" | "CANCELLED" }
        : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        org: { select: { id: true, name: true, slug: true, plan: true } },
        _count: { select: { entries: true, bets: true } },
      },
    });
    return NextResponse.json({ games });
  } catch (err) {
    return jsonError(err);
  }
}
