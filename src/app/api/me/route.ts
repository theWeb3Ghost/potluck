import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { rateLimitAsync, tooManyRequests } from "@/lib/rate-limit";

/** Current session profile with live balance. */
export async function GET(req: NextRequest) {
  const rl = await rateLimitAsync(req, "default");
  if (!rl.ok) return tooManyRequests(rl);

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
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
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Account unavailable" }, { status: 403 });
  }

  const orgs = await prisma.membership.findMany({
    where: { userId: user.id },
    include: {
      org: { select: { id: true, name: true, slug: true, plan: true, status: true, type: true } },
    },
  });

  return NextResponse.json({ user, orgs: orgs.map((m) => m.org) });
}
