import { notFound } from "next/navigation";
import Link from "next/link";
import { Button } from "@repo/ui/button";
import { DevelopmentTypologyManager } from "@/components/development/development-typology-manager";
import { DevelopmentPageShell } from "@/components/development/development-page-shell";
import { ApiErrorPanel } from "@/components/shared/api-error-panel";
import { ApiError } from "@/lib/api/client";
import { listPropertyFeatures } from "@/lib/api/property-feature";
import { listDevelopmentTypologies } from "@/lib/api/development-typology";
import { getDevelopment } from "@/lib/api/development";
import { listTenantCatalog } from "@/lib/api/real-estate-catalog";

type EmprendimientoTipologiasPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EmprendimientoTipologiasPage({
  params,
}: EmprendimientoTipologiasPageProps) {
  const { id } = await params;

  try {
    const [development, typologies, featureCatalog, groups, features, sets] = await Promise.all([
      getDevelopment(id),
      listDevelopmentTypologies(id),
      listPropertyFeatures(),
      listTenantCatalog("groups"),
      listTenantCatalog("features"),
      listTenantCatalog("option-sets"),
    ]);

    return (
      <DevelopmentPageShell developmentId={id} embedded>
        <div className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Tipologías
            </h2>
            <p className="text-sm text-muted">
              Modelos de unidades del emprendimiento{" "}
              <span className="font-medium text-foreground">
                {development.title}
              </span>
              .
            </p>
          </div>
          <DevelopmentTypologyManager
            developmentId={id}
            typologies={typologies}
            featureCatalog={featureCatalog}
            groups={groups.items}
            features={features.items}
            sets={sets.items}
          />
          <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
            <Link href={`/emprendimientos/${id}`}><Button variant="secondary">Volver a Datos generales</Button></Link>
            <Link href={`/emprendimientos/${id}/imagenes`}><Button>Continuar a Imágenes</Button></Link>
          </div>
        </div>
      </DevelopmentPageShell>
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
          : "No se pudieron cargar las unidades.";

    return (
      <DevelopmentPageShell developmentId={id} embedded>
        <ApiErrorPanel message={message} />
      </DevelopmentPageShell>
    );
  }
}
