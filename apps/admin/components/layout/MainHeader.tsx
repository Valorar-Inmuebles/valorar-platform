"use client";

import Link from "next/link";
import { IconSidebarToggle } from "@/components/layout/icons";
import { HeaderBreadcrumbs } from "@/components/layout/header-breadcrumbs";
import { useContentWidth } from "@/components/layout/content-width-context";
import { GlobalSearch } from "@/components/layout/global-search";
import { AdminIconButton } from "@/components/shared/admin-icon-button";
import { TenantSwitcher } from "@/components/layout/tenant-switcher";
import { UserAvatar } from "@/components/user/user-avatar";
import { Tooltip } from "@repo/ui/tooltip";
import { useSidebar } from "@/components/layout/sidebar-context";
import type { PlatformTenantOption } from "@/lib/api/types/platform-tenant";
import type { AuthUser } from "@/lib/auth/types";

type MainHeaderProps = {
  user: AuthUser;
  activeTenantId: string | null;
  tenantOptions: PlatformTenantOption[];
};

export function MainHeader({
  user,
  activeTenantId,
  tenantOptions,
}: MainHeaderProps) {
  const { collapsed, isMobile, toggleSidebar } = useSidebar();
  const { width, toggle } = useContentWidth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  return (
    <header className="admin-v2-header flex h-header shrink-0 items-center gap-2 border-b px-4 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <AdminIconButton
          variant="ghost"
          onClick={toggleSidebar}
          label={
            isMobile
              ? "Abrir menú"
              : collapsed
                ? "Expandir barra lateral"
                : "Contraer barra lateral"
          }
          aria-pressed={isMobile ? undefined : !collapsed}
          icon={<IconSidebarToggle className="size-4" />}
        />
        <HeaderBreadcrumbs />
      </div>

      {isSuperAdmin ? (
        <div className="hidden min-w-0 md:block md:w-[220px] lg:w-[260px]">
          <TenantSwitcher
            user={user}
            activeTenantId={activeTenantId}
            tenantOptions={tenantOptions}
            compact
          />
        </div>
      ) : null}

      <GlobalSearch user={user} activeTenantId={activeTenantId} />

      <AdminIconButton
        variant="ghost"
        onClick={toggle}
        label={width === "boxed" ? "Usar ancho completo" : "Usar ancho centrado"}
        aria-pressed={width === "boxed"}
        icon={
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
            <rect x="2" y="4" width="20" height="16" rx="2" />
            <path d={width === "boxed" ? "M5 7v10m14-10v10" : "M8 7v10m8-10v10"} />
          </svg>
        }
      />

      <Tooltip content={`${user.name} · Mi perfil`}><Link
        href="/configuracion/perfil"
        className="shrink-0 rounded-md"
        aria-label={`${user.name} · Mi perfil`}
      >
        <UserAvatar
          name={user.name}
          avatarUrl={user.avatarUrl}
          seed={user.id}
          size="sm"
        />
      </Link></Tooltip>
    </header>
  );
}
