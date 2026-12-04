import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/health - liveness check for uptime monitors.
 * Reports DB connectivity without leaking details.
 */
export async function GET(req: NextRequest) {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", db: "up", time: new Date().toISOString() });
  } catch {
    return NextResponse.json({ status: "ok", db: "down", time: new Date().toISOString() });
  }
}
