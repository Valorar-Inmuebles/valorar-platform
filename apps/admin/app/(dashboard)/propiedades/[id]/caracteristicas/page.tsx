import { redirect } from "next/navigation";

type PropiedadCaracteristicasPageProps = {
  params: Promise<{ id: string }>;
};

export default async function PropiedadCaracteristicasPage({ params }: PropiedadCaracteristicasPageProps) {
  const { id } = await params;
  redirect(`/propiedades/${id}#caracteristicas`);
}
