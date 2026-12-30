import { notFound } from "next/navigation";
import { PropertyImageManager } from "@/components/property/property-image-manager";
import { PropertyPageShell } from "@/components/property/property-page-shell";
import { ApiErrorPanel } from "@/components/shared/api-error-panel";
import { ApiError } from "@/lib/api/client";
import { listPropertyImages } from "@/lib/api/property-image";
import { getPropertyDetailContext } from "@/lib/api/property-detail-context";

type PropiedadImagenesPageProps = {
  params: Promise<{ id: string }>;
};

export default async function PropiedadImagenesPage({
  params,
}: PropiedadImagenesPageProps) {
  const { id } = await params;

  try {
    const [{ property, canEdit }, images] = await Promise.all([
      getPropertyDetailContext(id),
      listPropertyImages(id),
    ]);

    return (
      <PropertyPageShell propertyId={id} embedded>
        <div role="tabpanel" id="property-detail-tabs-panel-1" aria-labelledby="property-detail-tabs-tab-1" tabIndex={0} className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Imágenes
            </h2>
            <p className="text-sm text-muted">
              Galería e imágenes de la propiedad.
            </p>
          </div>
          <PropertyImageManager
            propertyId={id}
            propertyIsActive={property.isActive}
            canEdit={canEdit}
            images={images}
          />
        </div>
      </PropertyPageShell>
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }

    const message =
      error instanceof ApiError
        ? error.message
        : error instanceof Error
          ? error.message
          : "No se pudieron cargar las imágenes.";

    return (
      <PropertyPageShell propertyId={id} embedded>
        <ApiErrorPanel message={message} />
      </PropertyPageShell>
    );
  }
}
