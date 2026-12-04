import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";

/** GET /api/admin/stats - platform overview for the admin dashboard. */
export async function GET(req: NextRequest) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 3600_000);

    const [
      users,
      venues,
      activeVenues,
      gamesOpen,
      gamesCompleted,
      revenue,
      revenueToday,
      volumeAgg,
      volumeTodayAgg,
      pendingPayouts,
      recentSignups,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.org.count(),
      prisma.org.count({ where: { status: "ACTIVE" } }),
      prisma.game.count({ where: { status: "OPEN" } }),
      prisma.game.count({ where: { status: "COMPLETED" } }),
      prisma.platformRevenue.aggregate({ _sum: { amountCredits: true } }),
      prisma.platformRevenue.aggregate({
        where: { createdAt: { gte: dayAgo } },
        _sum: { amountCredits: true },
      }),
      prisma.ledgerEntry.aggregate({
        where: { type: "ENTRY_FEE", createdAt: { gte: new Date(now.getTime() - 30 * 86400_000) } },
        _sum: { amountCredits: true },
      }),
      prisma.ledgerEntry.aggregate({
        where: { type: "ENTRY_FEE", createdAt: { gte: dayAgo } },
        _sum: { amountCredits: true },
      }),
      prisma.payout.count({ where: { status: "PENDING" } }),
      prisma.user.count({ where: { createdAt: { gte: dayAgo } } }),
    ]);

    // Last 14 days of rake revenue for the mini chart
    const revenueSeries = await prisma.platformRevenue.findMany({
      where: { createdAt: { gte: new Date(now.getTime() - 14 * 86400_000) } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true, amountCredits: true, source: true },
    });

    return NextResponse.json({
      users,
      venues,
      activeVenues,
      gamesOpen,
      gamesCompleted,
      revenueCredits: revenue._sum.amountCredits ?? 0,
      revenueTodayCredits: revenueToday._sum.amountCredits ?? 0,
      volume30dCredits: Math.abs(volumeAgg._sum.amountCredits ?? 0),
      volumeTodayCredits: Math.abs(volumeTodayAgg._sum.amountCredits ?? 0),
      pendingPayouts,
      recentSignups,
      revenueSeries,
    });
  } catch (err) {
    return jsonError(err);
  }
}
