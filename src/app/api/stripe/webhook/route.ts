import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/security";

/**
 * Stripe webhook with mandatory signature verification.
 * Handles: credit top-ups, venue Pro subscriptions, cancellations.
 * Idempotent: LedgerEntry.refId holds the Stripe session id (unique index),
 * so replayed events can never double-credit a wallet.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !webhookSecret) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 503 });
  }

  const stripe = new Stripe(secret);
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const payload = await req.text(); // raw body required for verification
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const meta = session.metadata ?? {};
      const userId = meta.userId;

      // - Credit top-up (one-off payment) -
      if (meta.productId?.startsWith("CREDITS_") && userId) {
        const credits = Number(meta.credits ?? 0);
        if (credits > 0) {
          await prisma.$transaction(async (tx) => {
            const exists = await tx.ledgerEntry.findUnique({ where: { refId: session.id } });
            if (exists) return; // already processed
            await tx.user.update({
              where: { id: userId },
              data: {
                creditBalance: { increment: credits },
                totalDeposited: { increment: credits },
              },
            });
            await tx.ledgerEntry.create({
              data: {
                userId,
                type: "CREDIT_TOPUP",
                amountCredits: credits,
                refId: session.id,
                description: `Stripe top-up ${meta.productId}`,
              },
            });
          });
          await audit({
            actorId: userId,
            action: "STRIPE_TOPUP",
            resource: "ledger",
            meta: { credits, sessionId: session.id },
          });
        }
      }

      // - Venue Pro subscription -
      if (meta.productId === "VENUE_PRO" && meta.orgId) {
        const subId = String(session.subscription ?? session.id);
        await prisma.$transaction(async (tx) => {
          await tx.org.update({ where: { id: meta.orgId! }, data: { plan: "PRO" } });
          await tx.subscription.upsert({
            where: { stripeSubscriptionId: subId },
            create: {
              orgId: meta.orgId!,
              plan: "PRO",
              stripeSubscriptionId: subId,
              stripeCustomerId: String(session.customer ?? ""),
              status: "active",
            },
            update: { status: "active" },
          });
          await tx.platformRevenue.create({
            data: { amountCredits: 4900, source: "SUBSCRIPTION", orgId: meta.orgId! },
          });
          await tx.ledgerEntry.create({
            data: {
              orgId: meta.orgId!,
              type: "SUBSCRIPTION",
              amountCredits: 0,
              refId: `sub-${subId}`,
              description: "Venue Pro subscription activated",
            },
          });
        });
        await audit({
          actorId: userId,
          action: "SUBSCRIPTION_ACTIVATED",
          resource: "org",
          resourceId: meta.orgId,
          meta: { subId },
        });
      }
      break;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const record = await prisma.subscription.findUnique({
        where: { stripeSubscriptionId: sub.id },
      });
      if (record) {
        await prisma.subscription.update({
          where: { stripeSubscriptionId: sub.id },
          data: { status: "canceled" },
        });
        await prisma.org.update({ where: { id: record.orgId }, data: { plan: "FREE" } });
        await audit({
          action: "SUBSCRIPTION_CANCELLED",
          resource: "org",
          resourceId: record.orgId,
        });
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}
