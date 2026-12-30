import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@repo/ui/button";
import { PropertyForm } from "@/components/property/property-form";
import { PropertyPageShell } from "@/components/property/property-page-shell";
import { ApiErrorPanel } from "@/components/shared/api-error-panel";
import { ApiError } from "@/lib/api/client";
import { listPropertyFeatureAssignments } from "@/lib/api/property-feature-assignment";
import { listPropertyFeatures } from "@/lib/api/property-feature";
import { listTenantCatalog } from "@/lib/api/real-estate-catalog";
import { listUsers } from "@/lib/api/users";
import type { AssignableUserOption } from "@/lib/api/types/organization";
import { loadPropertyExecutiveContext } from "@/lib/property/load-property-executive-context";
import { requireSession } from "@/lib/auth/session";
import { sessionHasPermission } from "@/lib/auth/types";
import { loadCommercializationContext } from "@/lib/property/load-commercialization-context";

function toAssignableUsers(
  users: Awaited<ReturnType<typeof listUsers>>,
): AssignableUserOption[] {
  return users
    .filter((user) => user.isActive)
    .map((user) => ({ id: user.id, name: user.name }));
}

type PropiedadDetallePageProps = {
  params: Promise<{ id: string }>;
};

export default async function PropiedadDetallePage({
  params,
}: PropiedadDetallePageProps) {
  const { id } = await params;
  const session = await requireSession();

  try {
    const [
      { property },
      commercial,
      users,
      featureCatalog,
      featureAssignments,
      types, subtypes, groups, features, sets,
    ] = await Promise.all([
      loadPropertyExecutiveContext(id),
      loadCommercializationContext(id),
      sessionHasPermission(session.user, "user.read")
        ? listUsers()
        : Promise.resolve([]),
      listPropertyFeatures({ isActive: true }),
      listPropertyFeatureAssignments(id),
      listTenantCatalog("types"), listTenantCatalog("subtypes"), listTenantCatalog("groups"),
      listTenantCatalog("features"), listTenantCatalog("option-sets"),
    ]);
    const assignableUsers = toAssignableUsers(users);

    return (
      <PropertyPageShell propertyId={id} embedded>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">Datos generales</h2>
              <p className="text-sm text-muted">
                Información general del inmueble.
              </p>
            </div>
            <Link href="/propiedades">
              <Button variant="secondary" size="sm">
                Volver al listado
              </Button>
            </Link>
          </div>

          <PropertyForm
            mode="edit"
            property={property}
            assignableUsers={assignableUsers}
            featureCatalog={featureCatalog}
            featureAssignments={featureAssignments}
            catalogTypes={types.items}
            catalogSubtypes={subtypes.items}
            catalogGroups={groups.items}
            catalogFeatures={features.items}
            catalogSets={sets.items}
            commercialization={{
              propertyId: id,
              propertySlug: property.slug,
              canEdit: commercial.canEdit,
              activationFacts: { propertyIsActive: property.isActive, imageCount: commercial.imageCount, hasCoverImage: commercial.hasCoverImage },
              listings: commercial.listings,
              pricesByListingId: commercial.pricesByListingId,
              publishabilityByListingId: commercial.publishabilityByListingId,
            }}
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
          : "No se pudo cargar la propiedad.";

    return (
      <PropertyPageShell propertyId={id} embedded>
        <ApiErrorPanel message={message} />
      </PropertyPageShell>
    );
  }
}
