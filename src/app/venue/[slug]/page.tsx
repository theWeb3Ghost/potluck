import VenuePageClient from "@/components/venue-page-client";

export const dynamic = "force-dynamic";

export default async function VenuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <VenuePageClient slug={slug} />;
}
