import { NextRequest, NextResponse } from "next/server";
import { guard, isResponse, jsonError } from "@/lib/api-auth";
import { betSchema } from "@/lib/validation";
import { placeBet } from "@/lib/game-service";

/** POST /api/games/[id]/bets - place a prediction bet with credits. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guarded = await guard(req, "join");
  if (isResponse(guarded)) return guarded;
  try {
    const { id } = await ctx.params;
    const parsed = betSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid bet" },
        { status: 400 }
      );
    }
    const bet = await placeBet(
      id,
      guarded.userId,
      parsed.data.optionId,
      parsed.data.amountCredits,
      guarded.ip
    );
    return NextResponse.json({ bet }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
