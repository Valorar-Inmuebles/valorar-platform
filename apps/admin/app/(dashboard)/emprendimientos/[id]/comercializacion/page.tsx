import { redirect } from "next/navigation";

export default async function LegacyCommercialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/emprendimientos/${encodeURIComponent(id)}`);
}
