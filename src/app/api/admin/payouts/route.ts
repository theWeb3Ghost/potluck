import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";

/** GET /api/admin/payouts?status= - payout queue. */
export async function GET(req: NextRequest) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const status = new URL(req.url).searchParams.get("status");
    const payouts = await prisma.payout.findMany({
      where: status
        ? { status: status as "PENDING" | "APPROVED" | "PAID" | "REJECTED" }
        : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        user: { select: { email: true, name: true } },
        org: { select: { name: true, slug: true } },
      },
    });
    return NextResponse.json({ payouts });
  } catch (err) {
    return jsonError(err);
  }
}
