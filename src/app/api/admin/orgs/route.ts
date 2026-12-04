import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";

/** GET /api/admin/orgs - all venues with owner info. */
export async function GET(req: NextRequest) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const orgs = await prisma.org.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        owner: { select: { id: true, email: true, name: true } },
        _count: { select: { games: true, members: true } },
      },
    });
    return NextResponse.json({ orgs });
  } catch (err) {
    return jsonError(err);
  }
}
