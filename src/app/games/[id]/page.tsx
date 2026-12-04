import GamePlayClient from "@/components/game-play-client";

export const dynamic = "force-dynamic";

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GamePlayClient code={id} />;
}
