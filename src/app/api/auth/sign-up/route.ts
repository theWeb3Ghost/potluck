import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { signUpSchema } from "@/lib/validation";
import { rateLimitAsync, tooManyRequests } from "@/lib/rate-limit";
import { clientIp, sameOrigin, audit } from "@/lib/security";

/**
 * Account registration with email + password.
 * Rate limited and origin-checked; password hashed with bcrypt (10 rounds).
 */
export async function POST(req: NextRequest) {
  const rl = await rateLimitAsync(req, "auth");
  if (!rl.ok) return tooManyRequests(rl);

  if (!sameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = signUpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    );
  }
  const { name, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const isFirstUser = (await prisma.user.count()) === 0;

  const user = await prisma.user.create({
    data: {
      name,
      email,
      hashedPassword,
      emailVerified: new Date(),
      role: isFirstUser ? "ADMIN" : "USER",
    },
  });

  await audit({
    actorId: user.id,
    action: "USER_SIGNUP",
    resource: "user",
    resourceId: user.id,
    ip: clientIp(req),
  });

  return NextResponse.json({ ok: true });
}
