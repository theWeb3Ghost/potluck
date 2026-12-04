import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";

/** GET /api/admin/users?q= - search users. */
export async function GET(req: NextRequest) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
    const users = await prisma.user.findMany({
      where: q
        ? {
            OR: [
              { email: { contains: q, mode: "insensitive" } },
              { name: { contains: q, mode: "insensitive" } },
              { walletAddress: { contains: q.toLowerCase() } },
            ],
          }
        : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        role: true,
        status: true,
        creditBalance: true,
        totalDeposited: true,
        totalWon: true,
        walletAddress: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ users });
  } catch (err) {
    return jsonError(err);
  }
}
