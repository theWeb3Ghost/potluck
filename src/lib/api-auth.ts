import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { NextRequest } from "next/server";
import { sameOrigin, clientIp } from "./security";
import { rateLimitAsync, tooManyRequests } from "./rate-limit";
import { NextResponse } from "next/server";

/**
 * Shared helpers for API routes: session auth, org access checks,
 * rate limiting and origin validation in one call.
 */

export type AuthContext = {
  userId: string;
  role: string;
  req: NextRequest;
  ip: string;
};

export async function guard(
  req: NextRequest,
  bucket: "default" | "auth" | "draw" | "join" | "stripe" | "admin" = "default"
): Promise<AuthContext | NextResponse> {
  const rl = await rateLimitAsync(req, bucket);
  if (!rl.ok) return tooManyRequests(rl);

  // Mutations must come from our own origin (CSRF defense)
  if (req.method !== "GET" && !sameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  return { userId: session.user.id, role: session.user.role, req, ip: clientIp(req) };
}

export function isResponse(x: unknown): x is NextResponse {
  return x instanceof NextResponse;
}

/** Check the user can manage this org (owner, manager or admin). */
export async function canManageOrg(orgId: string, userId: string, role: string): Promise<boolean> {
  if (role === "ADMIN") return true;
  const membership = await prisma.membership.findUnique({
    where: { orgId_userId: { orgId, userId } },
  });
  return membership?.role === "OWNER" || membership?.role === "MANAGER";
}

/** Check the user is at least staff of the org. */
export async function isOrgStaff(orgId: string, userId: string, role: string): Promise<boolean> {
  if (role === "ADMIN") return true;
  const membership = await prisma.membership.findUnique({
    where: { orgId_userId: { orgId, userId } },
  });
  return Boolean(membership);
}

export function jsonError(err: unknown): NextResponse {
  const status = (err as { status?: number })?.status ?? 500;
  const message =
    err instanceof Error ? err.message : "Unexpected error. Please try again.";
  if (status >= 500) console.error(err);
  return NextResponse.json({ error: message }, { status: status >= 400 && status < 600 ? status : 500 });
}
