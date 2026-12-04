import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";

/** GET /api/admin/audit - security audit trail (most recent first). */
export async function GET(req: NextRequest) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 150,
      include: { actor: { select: { email: true, name: true } } },
    });
    return NextResponse.json({ logs });
  } catch (err) {
    return jsonError(err);
  }
}
