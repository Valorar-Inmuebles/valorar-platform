import { Suspense } from "react";
import { PublishBreadcrumbs } from "@/components/layout/header-breadcrumbs";
import { notFound } from "next/navigation";
import { PropertyExecutiveHeader } from "@/components/property/property-executive-header";
import { PropertyPublicationProvider } from "@/components/property/property-publication-control";
import { PropertyExecutiveKpis } from "@/components/property/property-executive-kpis";
import { PropertyExecutiveSkeleton } from "@/components/property/property-executive-skeleton";
import { PropertySubNav } from "@/components/property/property-sub-nav";
import { ApiError } from "@/lib/api/client";
import { loadPropertyExecutiveContext } from "@/lib/property/load-property-executive-context";
import { propertyDetailBreadcrumbs } from "@/lib/property/breadcrumbs";
import { requireSession } from "@/lib/auth/session";

type PropertyDetailLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
};

type PropertyExecutiveBarProps = {
  propertyId: string;
};

async function PropertyExecutiveBar({ propertyId }: PropertyExecutiveBarProps) {
  try {
    const [{ property, snapshot, canEdit }, session] = await Promise.all([
      loadPropertyExecutiveContext(propertyId), requireSession(),
    ]);

    return (
      <>
        <PublishBreadcrumbs items={propertyDetailBreadcrumbs(propertyId, property.title)} source="property-detail" />

        <div className="space-y-2">
          <PropertyExecutiveHeader property={property} snapshot={snapshot}
            canEdit={canEdit}
            canManageDeletion={session.user.role === "TENANT_ADMIN"} />
          <PropertyExecutiveKpis
            propertyId={propertyId}
            snapshot={snapshot}
          />
          <PropertySubNav propertyId={propertyId} />
        </div>
      </>
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }

    throw error;
  }
}

export default async function PropertyDetailLayout({
  children,
  params,
}: PropertyDetailLayoutProps) {
  const { id } = await params;

  return (
    <PropertyPublicationProvider propertyId={id}><div className="flex flex-col gap-4">
      <Suspense fallback={<PropertyExecutiveSkeleton />}>
        <PropertyExecutiveBar propertyId={id} />
      </Suspense>
      <div>{children}</div>
    </div></PropertyPublicationProvider>
  );
}
