import ManageGameClient from "@/components/manage-game-client";

export const dynamic = "force-dynamic";

export default async function ManageGamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ManageGameClient gameId={id} />;
}
