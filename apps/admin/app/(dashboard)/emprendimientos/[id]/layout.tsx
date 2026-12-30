import { Suspense } from "react";
import { PublishBreadcrumbs } from "@/components/layout/header-breadcrumbs";
import { notFound } from "next/navigation";
import { DevelopmentExecutiveHeader } from "@/components/development/development-executive-header";
import { DevelopmentPublicationProvider } from "@/components/development/development-publication-control";
import { DevelopmentExecutiveKpis } from "@/components/development/development-executive-kpis";
import { DevelopmentExecutiveSkeleton } from "@/components/development/development-executive-skeleton";
import { DevelopmentSubNav } from "@/components/development/development-sub-nav";
import { ApiError } from "@/lib/api/client";
import { loadDevelopmentExecutiveContext } from "@/lib/development/load-development-executive-context";
import { developmentDetailBreadcrumbs } from "@/lib/development/breadcrumbs";
import { requireSession } from "@/lib/auth/session";
import { hasPermission } from "@repo/rbac";

type DevelopmentDetailLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
};

type DevelopmentExecutiveBarProps = {
  developmentId: string;
};

async function DevelopmentExecutiveBar({
  developmentId,
}: DevelopmentExecutiveBarProps) {
  try {
    const [{ development, snapshot }, session] = await Promise.all([
      loadDevelopmentExecutiveContext(developmentId), requireSession(),
    ]);

    return (
      <>
        <PublishBreadcrumbs items={developmentDetailBreadcrumbs(developmentId, development.title)} source="development-detail" />

        <div className="sticky top-0 z-20 -mx-1 space-y-2 bg-[var(--background,#fafafa)]/95 px-1 pb-2 pt-1 backdrop-blur supports-[backdrop-filter]:bg-[var(--background,#fafafa)]/80">
          <DevelopmentExecutiveHeader
            development={development}
            snapshot={snapshot}
            canEdit={hasPermission(session.user.role, "development.update")}
          />
          <DevelopmentExecutiveKpis
            developmentId={developmentId}
            snapshot={snapshot}
          />
          <DevelopmentSubNav developmentId={developmentId} />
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

export default async function DevelopmentDetailLayout({
  children,
  params,
}: DevelopmentDetailLayoutProps) {
  const { id } = await params;

  return (
    <DevelopmentPublicationProvider><div className="flex flex-col gap-4">
      <Suspense fallback={<DevelopmentExecutiveSkeleton />}>
        <DevelopmentExecutiveBar developmentId={id} />
      </Suspense>
      <div>{children}</div>
    </div></DevelopmentPublicationProvider>
  );
}
