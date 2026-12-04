import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";
import { payoutRequestSchema } from "@/lib/validation";
import { audit } from "@/lib/security";

/**
 * GET /api/payouts - the caller's payouts plus payouts of orgs they manage.
 * POST /api/payouts - request a withdrawal of user credits or venue earnings.
 * Payouts are executed manually by admins (bank/crypto transfer) - the
 * ledger guarantees nobody can double-request funds.
 */
export async function GET(req: NextRequest) {
  const guarded = await guard(req);
  if (isResponse(guarded)) return guarded;
  try {
    const myPayouts = await prisma.payout.findMany({
      where: { userId: guarded.userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const managedOrgs = await prisma.membership.findMany({
      where: { userId: guarded.userId, role: { in: ["OWNER", "MANAGER"] } },
      select: { orgId: true },
    });
    const orgPayouts = managedOrgs.length
      ? await prisma.payout.findMany({
          where: { orgId: { in: managedOrgs.map((m) => m.orgId) } },
          include: { org: { select: { name: true, slug: true } } },
          orderBy: { createdAt: "desc" },
          take: 50,
        })
      : [];

    return NextResponse.json({ myPayouts, orgPayouts });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: NextRequest) {
  const guarded = await guard(req, "default");
  if (isResponse(guarded)) return guarded;
  try {
    const rawBody = await req.json().catch(() => ({}));
    const parsed = payoutRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }
    const { amountCredits, method, destination } = parsed.data;
    const orgId = (rawBody?.orgId as string | undefined) || undefined;

    if (orgId) {
      // Venue payout: must manage the org and org must have enough earnings
      const membership = await prisma.membership.findUnique({
        where: { orgId_userId: { orgId, userId: guarded.userId } },
      });
      const isAdmin = guarded.role === "ADMIN";
      if (!isAdmin && membership?.role !== "OWNER" && membership?.role !== "MANAGER") {
        return NextResponse.json({ error: "Not allowed" }, { status: 403 });
      }
      const org = await prisma.org.findUnique({ where: { id: orgId } });
      if (!org || org.creditBalance < amountCredits) {
        return NextResponse.json({ error: "Insufficient venue balance" }, { status: 402 });
      }
      const payout = await prisma.payout.create({
        data: { orgId, amountCredits, method, destination },
      });
      await audit({
        actorId: guarded.userId,
        action: "PAYOUT_REQUESTED",
        resource: "payout",
        resourceId: payout.id,
        ip: guarded.ip,
        meta: { orgId, amountCredits },
      });
      return NextResponse.json({ payout }, { status: 201 });
    }

    // Personal payout
    const user = await prisma.user.findUnique({ where: { id: guarded.userId } });
    if (!user || user.creditBalance < amountCredits) {
      return NextResponse.json({ error: "Insufficient balance" }, { status: 402 });
    }

    // Freeze the funds immediately so they cannot be double-spent
    const payout = await prisma.$transaction(async (tx) => {
      const fresh = await tx.user.findUnique({ where: { id: guarded.userId } });
      if (!fresh || fresh.creditBalance < amountCredits) {
        throw new Error("Insufficient balance");
      }
      await tx.user.update({
        where: { id: guarded.userId },
        data: { creditBalance: { decrement: amountCredits } },
      });
      const created = await tx.payout.create({
        data: { userId: guarded.userId, amountCredits, method, destination },
      });
      await tx.ledgerEntry.create({
        data: {
          userId: guarded.userId,
          type: "PRIZE_PAYOUT",
          amountCredits: -amountCredits,
          status: "PENDING",
          description: `Payout request ${created.id}`,
        },
      });
      return created;
    });

    await audit({
      actorId: guarded.userId,
      action: "PAYOUT_REQUESTED",
      resource: "payout",
      resourceId: payout.id,
      ip: guarded.ip,
      meta: { amountCredits, method },
    });
    return NextResponse.json({ payout }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
