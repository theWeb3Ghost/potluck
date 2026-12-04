import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";
import { adminOrgUpdateSchema } from "@/lib/validation";
import { audit } from "@/lib/security";

/** GET /api/admin/orgs - all venues with owner info. */
export async function GET(req: NextRequest) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const orgs = await prisma.org.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        owner: { select: { id: true, email: true, name: true } },
        _count: { select: { games: true, members: true } },
      },
    });
    return NextResponse.json({ orgs });
  } catch (err) {
    return jsonError(err);
  }
}

/** PATCH /api/admin/orgs/[id] - approve, suspend, change plan or fees. */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const { id } = await ctx.params;
    const parsed = adminOrgUpdateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    const updated = await prisma.org.update({
      where: { id },
      data: {
        status: parsed.data.status,
        plan: parsed.data.plan,
        rakeBps: parsed.data.rakeBps,
        venueFeeBps: parsed.data.venueFeeBps,
      },
    });
    await audit({
      actorId: guarded.userId,
      action: "ADMIN_ORG_UPDATE",
      resource: "org",
      resourceId: id,
      ip: guarded.ip,
      meta: parsed.data,
    });
    return NextResponse.json({ org: updated });
  } catch (err) {
    return jsonError(err);
  }
}
