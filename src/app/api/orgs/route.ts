import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, jsonError } from "@/lib/api-auth";
import { orgCreateSchema } from "@/lib/validation";
import { audit } from "@/lib/security";

/** GET /api/orgs - orgs the current user belongs to. */
export async function GET(req: NextRequest) {
  const guarded = await guard(req);
  if (isResponse(guarded)) return guarded;
  try {
    const memberships = await prisma.membership.findMany({
      where: { userId: guarded.userId },
      include: {
        org: {
          include: { _count: { select: { games: true, members: true } } },
        },
      },
    });
    return NextResponse.json({
      orgs: memberships.map((m) => ({ ...m.org, myRole: m.role })),
    });
  } catch (err) {
    return jsonError(err);
  }
}

/** POST /api/orgs - create a venue. Any signed-in user can open a venue. */
export async function POST(req: NextRequest) {
  const guarded = await guard(req, "default");
  if (isResponse(guarded)) return guarded;
  try {
    const parsed = orgCreateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }
    const data = parsed.data;

    // Generate a unique slug from the name
    const base = data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|$)/g, "")
      .slice(0, 40) || "venue";
    let slug = base;
    let suffix = 1;
    while (await prisma.org.findUnique({ where: { slug } })) {
      slug = `${base}-${++suffix}`;
    }

    const org = await prisma.$transaction(async (tx) => {
      const created = await tx.org.create({
        data: {
          name: data.name,
          slug,
          description: data.description,
          type: data.type,
          city: data.city,
          country: data.country,
          ownerId: guarded.userId,
          // venues start in PENDING; the first venue a user opens activates
          // immediately so the product is usable without manual onboarding
          status: (await tx.org.count({ where: { ownerId: guarded.userId } })) === 0
            ? "ACTIVE"
            : "PENDING",
        },
      });
      await tx.membership.create({
        data: { orgId: created.id, userId: guarded.userId, role: "OWNER" },
      });
      if (guarded.role === "USER") {
        await tx.user.update({
          where: { id: guarded.userId },
          data: { role: "VENUE_OWNER" },
        });
      }
      return created;
    });

    await audit({
      actorId: guarded.userId,
      action: "ORG_CREATED",
      resource: "org",
      resourceId: org.id,
      ip: guarded.ip,
      meta: { name: org.name, type: org.type },
    });
    return NextResponse.json({ org }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
