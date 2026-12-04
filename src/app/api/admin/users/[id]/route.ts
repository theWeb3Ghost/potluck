import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";
import { adminUserUpdateSchema } from "@/lib/validation";
import { audit } from "@/lib/security";

/** PATCH /api/admin/users/[id] - change role or status. */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req, "admin");
  if (isResponse(guarded)) return guarded;
  if (guarded.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const { id } = await ctx.params;
    const parsed = adminUserUpdateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    if (id === guarded.userId) {
      return NextResponse.json({ error: "You cannot modify your own account" }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { role: parsed.data.role, status: parsed.data.status },
    });
    await audit({
      actorId: guarded.userId,
      action: "ADMIN_USER_UPDATE",
      resource: "user",
      resourceId: id,
      ip: guarded.ip,
      meta: parsed.data,
    });
    return NextResponse.json({
      user: { id: updated.id, role: updated.role, status: updated.status },
    });
  } catch (err) {
    return jsonError(err);
  }
}
