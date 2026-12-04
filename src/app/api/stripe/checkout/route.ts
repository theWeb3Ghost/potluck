import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { guard, isResponse, canManageOrg, jsonError } from "@/lib/api-auth";

/**
 * Stripe checkout for credit packs and venue Pro subscriptions.
 * Prices are defined server-side only - clients can never set amounts.
 * The platform runs fine without Stripe configured (crypto-only mode);
 * checkout returns 503 with setup instructions when the key is absent.
 */

const CATALOG: Record<string, { amount: number; mode: "payment"; label: string; credits: number }> = {
  CREDITS_5: { amount: 500, mode: "payment", label: "500 credits ($5)", credits: 500 },
  CREDITS_20: { amount: 2000, mode: "payment", label: "2,000 credits ($20)", credits: 2000 },
  CREDITS_50: { amount: 5000, mode: "payment", label: "5,000 credits ($50)", credits: 5000 },
};

export async function POST(req: NextRequest) {
  const guarded = await guard(req, "stripe");
  if (isResponse(guarded)) return guarded;
  try {
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) {
      return NextResponse.json(
        { error: "Stripe is not configured on this deployment. Add STRIPE_SECRET_KEY." },
        { status: 503 }
      );
    }
    const stripe = new Stripe(secret);

    const body = await req.json().catch(() => ({}));
    const productId = String(body?.productId ?? "");
    const orgId = body?.orgId ? String(body.orgId) : undefined;
    const appUrl =
      process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    // Subscription plan for a venue the caller manages
    if (productId === "VENUE_PRO") {
      if (!orgId) return NextResponse.json({ error: "orgId required for plans" }, { status: 400 });
      const ok = await canManageOrg(orgId, guarded.userId, guarded.role);
      if (!ok) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [
          {
            price_data: {
              currency: "usd",
              unit_amount: 4900, // $49.00 / month
              recurring: { interval: "month" },
              product_data: { name: "PotLuck Venue Pro" },
            },
            quantity: 1,
          },
        ],
        metadata: { userId: guarded.userId, productId, orgId },
        success_url: `${appUrl}/dashboard/settings?upgraded=1`,
        cancel_url: `${appUrl}/dashboard/settings`,
      });
      return NextResponse.json({ url: session.url });
    }

    const product = CATALOG[productId];
    if (!product) return NextResponse.json({ error: "Unknown product" }, { status: 400 });

    const session = await stripe.checkout.sessions.create({
      mode: product.mode,
      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: product.amount,
            product_data: { name: `PotLuck ${product.label}` },
          },
          quantity: 1,
        },
      ],
      metadata: { userId: guarded.userId, productId, credits: String(product.credits) },
      success_url: `${appUrl}/wallet?topup=success`,
      cancel_url: `${appUrl}/wallet`,
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    return jsonError(err);
  }
}
