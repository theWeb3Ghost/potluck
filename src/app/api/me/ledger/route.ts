import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";

/** GET /api/me/ledger - the signed-in user's transaction history. */
export async function GET(req: NextRequest) {
  const guarded = await guard(req);
  if (isResponse(guarded)) return guarded;
  try {
    const entries = await prisma.ledgerEntry.findMany({
      where: { userId: guarded.userId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        type: true,
        amountCredits: true,
        description: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ entries });
  } catch (err) {
    return jsonError(err);
  }
}
