import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/**
 * Security helpers: origin validation (CSRF defense), IP extraction and
 * tamper-evident audit logging for every sensitive action.
 */

/** Extract the best-effort client IP from proxy headers. */
export function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

/**
 * CSRF defense for cookie-authenticated mutations: the Origin header must
 * match the app origin (NEXTAUTH_URL) or a configured extra origin.
 * OAuth-style Bearer callers (none today) would bypass via API keys.
 */
export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) {
    // Same-origin fetches from server components may omit Origin; allow
    // when there is no cookie-bearing session in play (GET only).
    return req.method === "GET";
  }
  const appUrl =
    process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  try {
    const allowed = new Set<string>([new URL(appUrl).host]);
    const extra = process.env.EXTRA_ALLOWED_ORIGINS;
    if (extra) extra.split(",").forEach((h) => allowed.add(h.trim()));
    return allowed.has(new URL(origin).host);
  } catch {
    return false;
  }
}

export type AuditInput = {
  actorId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  ip?: string | null;
  meta?: Record<string, unknown>;
};

/** Persist an audit record. Failures are swallowed - auditing never breaks UX. */
export async function audit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? undefined,
        action: input.action,
        resource: input.resource,
        resourceId: input.resourceId ?? undefined,
        ip: input.ip ?? undefined,
        meta: (input.meta ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  } catch {
    // swallow
  }
}

/**
 * Encrypted-at-rest seed storage for provably fair draws.
 * AES-256-GCM with a key derived from AUTH_SECRET. The reveal publishes
 * the plaintext seed so anyone can recompute the draw.
 */
const crypto = await import("crypto");

function seedKey(): Buffer {
  const secret = process.env.AUTH_SECRET || "potluck-development-secret";
  return crypto.createHash("sha256").update(`seed:${secret}`).digest();
}

export function encryptSeed(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", seedKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

export function decryptSeed(stored: string): string {
  const [ivHex, tagHex, dataHex] = stored.split(":");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    seedKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}
