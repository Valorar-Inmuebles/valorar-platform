"use client";

import type { ReactNode } from "react";
import { ContentWidthProvider, useContentWidth } from "@/components/layout/content-width-context";
import { HeaderBreadcrumbProvider } from "@/components/layout/header-breadcrumbs";
import { AdminFloatingPositioner } from "@/components/layout/admin-floating-positioner";
import { MainHeader } from "@/components/layout/MainHeader";
import { MainSidebar } from "@/components/layout/MainSidebar";
import { SidebarProvider } from "@/components/layout/sidebar-context";
import { sessionToNavContext } from "@/lib/auth/nav-context";
import type { PlatformTenantOption } from "@/lib/api/types/platform-tenant";
import type { AdminSession } from "@/lib/auth/types";

type MainLayoutProps = {
  children: ReactNode;
  session: AdminSession;
  activeTenantId: string | null;
  tenantOptions: PlatformTenantOption[];
};

export function MainLayout({
  children,
  session,
  activeTenantId,
  tenantOptions,
}: MainLayoutProps) {
  const navContext = sessionToNavContext(session.user);
  return (
    <SidebarProvider>
      <ContentWidthProvider>
        <HeaderBreadcrumbProvider>
          <MainLayoutContent session={session} activeTenantId={activeTenantId} tenantOptions={tenantOptions} navContext={navContext}>{children}</MainLayoutContent>
        </HeaderBreadcrumbProvider>
      </ContentWidthProvider>
    </SidebarProvider>
  );
}

function MainLayoutContent({ children, session, activeTenantId, tenantOptions, navContext }: MainLayoutProps & { navContext: ReturnType<typeof sessionToNavContext> }) {
  const { width } = useContentWidth();
  return (
      <div className="admin-v2-shell flex min-h-screen bg-background text-foreground antialiased">
        <AdminFloatingPositioner />
        <MainSidebar
          navContext={navContext}
          user={session.user}
          activeTenantId={activeTenantId}
          tenantOptions={tenantOptions}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="sticky top-0 z-30 bg-background">
            <MainHeader
              user={session.user}
              activeTenantId={activeTenantId}
              tenantOptions={tenantOptions}
            />
          </div>

          <main
            id="admin-main-content"
            className="min-h-[calc(100vh_-_var(--header-height))] min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-6"
          >
            <div
              className="admin-v2-content"
              data-width={width}
            >
              {children}
            </div>
          </main>
        </div>
      </div>
  );
}
