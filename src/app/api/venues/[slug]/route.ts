import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimitAsync, tooManyRequests } from "@/lib/rate-limit";
import { jsonError } from "@/lib/api-auth";

/** GET /api/venues/[slug] - public venue profile + games. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const rl = await rateLimitAsync(req, "default");
  if (!rl.ok) return tooManyRequests(rl);
  try {
    const { slug } = await ctx.params;
    const venue = await prisma.org.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        type: true,
        plan: true,
        status: true,
        city: true,
        country: true,
      },
    });
    if (!venue || venue.status !== "ACTIVE") {
      return NextResponse.json({ error: "Venue not found" }, { status: 404 });
    }

    const games = await prisma.game.findMany({
      where: { orgId: venue.id, status: { in: ["OPEN", "COMPLETED"] } },
      orderBy: { createdAt: "desc" },
      take: 12,
      include: { _count: { select: { entries: true } } },
    });

    return NextResponse.json({
      venue,
      games: games.map((g) => ({
        id: g.id,
        code: g.code,
        title: g.title,
        type: g.type,
        status: g.status,
        entryFeeCredits: g.entryFeeCredits,
        totalPotCredits: g.totalPotCredits,
        entriesCount: g._count.entries,
        winnersCount: g.winnersCount,
      })),
    });
  } catch (err) {
    return jsonError(err);
  }
}
