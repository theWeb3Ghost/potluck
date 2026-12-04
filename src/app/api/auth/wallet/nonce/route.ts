import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { redis } from "@/lib/redis";
import { rateLimitAsync, tooManyRequests } from "@/lib/rate-limit";

/**
 * SIWE nonce endpoint. The client fetches a one-time nonce, signs the
 * EIP-4361 message with the connected wallet, and the wallet credentials
 * provider consumes the nonce exactly once.
 */
export async function POST(req: NextRequest) {
  const rl = await rateLimitAsync(req, "auth");
  if (!rl.ok) return tooManyRequests(rl);

  let address = "";
  try {
    const body = await req.json();
    address = String(body?.address ?? "").toLowerCase();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!/^0x[a-f0-9]{40}$/.test(address)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }

  const nonce = randomBytes(16).toString("hex");
  await redis.set(`siwe:${nonce}`, address, 600); // 10 minutes, single use
  return NextResponse.json({ nonce });
}
