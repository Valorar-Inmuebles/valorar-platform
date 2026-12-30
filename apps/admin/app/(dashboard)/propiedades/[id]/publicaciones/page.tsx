import { redirect } from "next/navigation";

type PropiedadComercializacionPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
};

export default async function PropiedadComercializacionPage({ params, searchParams }: PropiedadComercializacionPageProps) {
  const { id } = await params;
  const { edit } = await searchParams;
  const query = edit ? `?edit=${encodeURIComponent(edit)}` : "";
  redirect(`/propiedades/${id}${query}#comercializacion`);
}
