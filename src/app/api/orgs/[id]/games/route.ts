import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, isOrgStaff, jsonError } from "@/lib/api-auth";

/** GET /api/orgs/[id]/games - games of one of my orgs (staff+). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req);
  if (isResponse(guarded)) return guarded;
  try {
    const { id } = await ctx.params;
    const staff = await isOrgStaff(id, guarded.userId, guarded.role);
    if (!staff) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

    const games = await prisma.game.findMany({
      where: { orgId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { _count: { select: { entries: true, bets: true } } },
    });

    const org = await prisma.org.findUnique({ where: { id }, select: { creditBalance: true } });

    return NextResponse.json({
      games: games.map((g) => ({
        id: g.id,
        code: g.code,
        title: g.title,
        type: g.type,
        status: g.status,
        entryFeeCredits: g.entryFeeCredits,
        totalPotCredits: g.totalPotCredits,
        rakeCredits: g.rakeCredits,
        venueFeeCredits: g.venueFeeCredits,
        payoutCredits: g.payoutCredits,
        winnersCount: g.winnersCount,
        endsAt: g.endsAt,
        entriesCount: g._count.entries,
        betsCount: g._count.bets,
      })),
      org,
    });
  } catch (err) {
    return jsonError(err);
  }
}
