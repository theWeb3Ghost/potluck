import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";
import { adminPayoutSchema } from "@/lib/validation";
import { audit } from "@/lib/security";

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

/** PATCH /api/admin/payouts/[id] - approve / reject / mark paid. */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const { id } = await ctx.params;
    const parsed = adminPayoutSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    const payout = await prisma.payout.findUnique({ where: { id } });
    if (!payout) return NextResponse.json({ error: "Payout not found" }, { status: 404 });

    if (parsed.data.action === "REJECT") {
      // Refund frozen credits back to the user
      if (payout.userId && payout.status !== "REJECTED" && payout.status !== "PAID") {
        await prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: payout.userId! },
            data: { creditBalance: { increment: payout.amountCredits } },
          });
          await tx.ledgerEntry.updateMany({
            where: { userId: payout.userId, description: { contains: payout.id } },
            data: { status: "FAILED" },
          });
          await tx.payout.update({
            where: { id },
            data: {
              status: "REJECTED",
              reviewedById: guarded.userId,
              note: parsed.data.note,
            },
          });
        });
      } else {
        await prisma.payout.update({
          where: { id },
          data: { status: "REJECTED", reviewedById: guarded.userId, note: parsed.data.note },
        });
      }
    } else if (parsed.data.action === "APPROVE") {
      await prisma.payout.update({
        where: { id },
        data: { status: "APPROVED", reviewedById: guarded.userId, note: parsed.data.note },
      });
    } else if (parsed.data.action === "MARK_PAID") {
      // Venue payouts settle against the venue balance when marked paid
      if (payout.orgId && payout.status !== "PAID") {
        await prisma.$transaction(async (tx) => {
          await tx.org.update({
            where: { id: payout.orgId! },
            data: { creditBalance: { decrement: payout.amountCredits } },
          });
          await tx.payout.update({
            where: { id },
            data: { status: "PAID", reviewedById: guarded.userId, note: parsed.data.note },
          });
          await tx.ledgerEntry.create({
            data: {
              orgId: payout.orgId!,
              type: "PRIZE_PAYOUT",
              amountCredits: -payout.amountCredits,
              description: `Venue payout executed ${payout.id}`,
            },
          });
        });
      } else {
        await prisma.payout.update({
          where: { id },
          data: { status: "PAID", reviewedById: guarded.userId, note: parsed.data.note },
        });
      }
    }

    await audit({
      actorId: guarded.userId,
      action: `ADMIN_PAYOUT_${parsed.data.action}`,
      resource: "payout",
      resourceId: id,
      ip: guarded.ip,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
