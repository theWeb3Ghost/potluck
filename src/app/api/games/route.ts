import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guard, isResponse, canManageOrg, jsonError } from "@/lib/api-auth";
import { gameCreateSchema } from "@/lib/validation";
import { createGame } from "@/lib/game-service";

/** GET /api/games - public list of open games (browse + landing). */
export async function GET(req: NextRequest) {
  const guarded = await guard(req);
  if (isResponse(guarded)) {
    // Public listing works for guests too
    if (guarded.status === 401) return listGames(req);
    return guarded;
  }
  return listGames(req);
}

async function listGames(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const type = url.searchParams.get("type") ?? undefined;
    const orgId = url.searchParams.get("orgId") ?? undefined;
    const take = Math.min(Number(url.searchParams.get("take") ?? 24), 50);

    const games = await prisma.game.findMany({
      where: {
        status: "OPEN",
        ...(type ? { type: type as "RAFFLE_ONCHAIN" | "RAFFLE_JACKPOT" | "PREDICTION" } : {}),
        ...(orgId ? { orgId } : {}),
        org: { status: "ACTIVE" },
      },
      include: {
        org: { select: { name: true, slug: true, type: true, city: true, plan: true } },
        _count: { select: { entries: true, bets: true } },
      },
      orderBy: { createdAt: "desc" },
      take,
    });

    return NextResponse.json({
      games: games.map((g) => ({
        id: g.id,
        code: g.code,
        title: g.title,
        description: g.description,
        type: g.type,
        status: g.status,
        entryFeeCredits: g.entryFeeCredits,
        totalPotCredits: g.totalPotCredits,
        winnersCount: g.winnersCount,
        endsAt: g.endsAt,
        settlesAt: g.settlesAt,
        serverSeedHash: g.serverSeedHash,
        question: g.question,
        entriesCount: g._count.entries,
        betsCount: g._count.bets,
        org: g.org,
      })),
    });
  } catch (err) {
    return jsonError(err);
  }
}

/** POST /api/games - venue owners create a game. */
export async function POST(req: NextRequest) {
  const guarded = await guard(req, "join");
  if (isResponse(guarded)) return guarded;
  try {
    const body = await req.json();
    const parsed = gameCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }
    const data = parsed.data;

    // Determine org: from body, or the caller's first owned org
    let orgId = (body?.orgId as string) ?? "";
    if (orgId) {
      const ok = await canManageOrg(orgId, guarded.userId, guarded.role);
      if (!ok) return NextResponse.json({ error: "You cannot manage this venue" }, { status: 403 });
    } else {
      const owned = await prisma.membership.findFirst({
        where: { userId: guarded.userId, role: { in: ["OWNER", "MANAGER"] } },
      });
      if (!owned) {
        return NextResponse.json({ error: "Create a venue first" }, { status: 400 });
      }
      orgId = owned.orgId;
    }

    const game = await createGame({
      orgId,
      actorId: guarded.userId,
      title: data.title,
      description: data.description,
      type: data.type,
      entryFeeCredits: data.entryFeeCredits,
      minEntries: data.minEntries,
      maxEntries: data.maxEntries,
      winnersCount: data.winnersCount,
      endsAt: data.endsAt,
      clientSeed: data.clientSeed,
      contractAddress: data.contractAddress,
      chainId: data.chainId,
      question: data.question,
      options: data.options,
      settlesAt: data.settlesAt,
    });

    return NextResponse.json({ game }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
