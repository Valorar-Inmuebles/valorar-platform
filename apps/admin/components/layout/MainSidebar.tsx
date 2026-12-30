"use client";

import Link from "next/link";
import { Tooltip } from "@repo/ui/tooltip";
import { usePathname, useRouter } from "next/navigation";
import { useToast } from "@repo/ui/toast";
import { NavIcon } from "@/components/layout/icons";
import {
  DEFAULT_TENANT_NAME,
  TenantBrandMark,
} from "@/components/branding/tenant-brand-mark";
import {
  getVisibleNavigation,
  isNavItemVisible,
  matchNavPath,
  type NavItem,
  type NavViewerContext,
} from "@/components/layout/nav-config";
import { useSidebar } from "@/components/layout/sidebar-context";
import { TenantSwitcher } from "@/components/layout/tenant-switcher";
import { UserAvatar } from "@/components/user/user-avatar";
import { cn } from "@/lib/cn";
import type { PlatformTenantOption } from "@/lib/api/types/platform-tenant";
import type { AuthUser } from "@/lib/auth/types";

const itemBase =
  "admin-v2-nav-item relative flex h-8 w-full items-center gap-2 overflow-hidden rounded-md px-2 text-xs font-normal text-sidebar-foreground outline-none transition-colors duration-150";

const stateActive = "bg-sidebar-accent text-sidebar-foreground font-medium";
const stateIdle = "hover:bg-sidebar-accent hover:text-sidebar-foreground";

function NavLinkRow({
  item,
  pathname,
  onNavigate,
  onSignOut,
}: {
  item: NavItem;
  pathname: string;
  onNavigate: () => void;
  onSignOut: () => void;
}) {
  if (item.action === "sign-out") {
    return (
      <li>
        <button
          type="button"
          onClick={onSignOut}
          className={cn(itemBase, "cursor-pointer", stateIdle)}
        >
          <span className="flex size-4 shrink-0 items-center justify-center text-sidebar-muted">
            <NavIcon id={item.iconId} className="size-4" />
          </span>
          <span className="min-w-0 flex-1 truncate text-left">
            {item.label}
          </span>
        </button>
      </li>
    );
  }

  if (!item.href) return null;
  const active = matchNavPath(pathname, item.href);

  return (
    <li>
      <Link
        href={item.href}
        prefetch={item.id === "platform-real-estate-catalog" ? false : undefined}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(itemBase, active ? stateActive : stateIdle)}
      >
        <span
          className={cn(
            "flex size-4 shrink-0 items-center justify-center",
            active ? "text-sidebar-foreground" : "text-sidebar-muted",
          )}
        >
          <NavIcon id={item.iconId} className="size-4" />
        </span>
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
      </Link>
    </li>
  );
}

function CollapsedItem({
  item,
  pathname,
  onNavigate,
  onSignOut,
}: {
  item: NavItem;
  pathname: string;
  onNavigate: () => void;
  onSignOut: () => void;
}) {
  const active = item.href ? matchNavPath(pathname, item.href) : false;

  const cls = cn(
    "admin-v2-nav-item flex size-8 items-center justify-center rounded-md outline-none transition-colors duration-150",
    active
      ? "bg-sidebar-accent text-sidebar-foreground"
      : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground",
  );

  if (item.action === "sign-out") {
    return (
      <li>
        <Tooltip content={item.label}><button
          type="button"
          onClick={onSignOut}
          className={cls}
          aria-label={item.label}
        >
          <NavIcon id={item.iconId} className="size-4" />
        </button></Tooltip>
      </li>
    );
  }

  if (!item.href) return null;

  return (
    <li>
      <Tooltip content={item.label}><Link
        href={item.href}
        prefetch={item.id === "platform-real-estate-catalog" ? false : undefined}
        onClick={onNavigate}
        className={cls}
        aria-current={active ? "page" : undefined}
        aria-label={item.label}
      >
        <NavIcon id={item.iconId} className="size-4" />
      </Link></Tooltip>
    </li>
  );
}

type MainSidebarProps = {
  navContext: NavViewerContext;
  user: AuthUser;
  activeTenantId: string | null;
  tenantOptions: PlatformTenantOption[];
};

export function MainSidebar({
  navContext,
  user,
  activeTenantId,
  tenantOptions,
}: MainSidebarProps) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { collapsed, mobileOpen, isMobile, closeMobile } = useSidebar();
  const { toast } = useToast();
  const isCollapsed = isMobile ? false : collapsed;

  const activeTenant = tenantOptions.find(
    (option) => option.id === activeTenantId,
  );
  const tenantName = activeTenant?.name ?? DEFAULT_TENANT_NAME;
  const tenantLogoUrl = activeTenant?.logoUrl ?? null;

  const handleNavigate = () => {
    if (isMobile) closeMobile();
  };

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("No se pudo cerrar sesión.");
    }
  };

  return (
    <>
      {isMobile && mobileOpen && (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
          onClick={closeMobile}
        />
      )}

      <aside
        data-collapsed={isCollapsed}
        className={cn(
          "admin-v2-sidebar flex h-screen shrink-0 flex-col border-r border-sidebar-border transition-[width,transform] duration-200 ease-out",
          "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:shadow-xl",
          mobileOpen ? "max-md:translate-x-0" : "max-md:-translate-x-full",
          "md:sticky md:top-0 md:translate-x-0",
        )}
      >
        <div
          className={cn(
            "flex h-header shrink-0 flex-col justify-center border-b border-sidebar-border",
            isCollapsed ? "items-center px-2" : "px-3",
          )}
        >
          {isCollapsed ? (
            <Tooltip content={`${tenantName} · Inicio`}><Link
              href="/"
              onClick={handleNavigate}
              className="rounded-md p-1 transition hover:bg-sidebar-accent"
              aria-label={`${tenantName} — Panel de Administración — Inicio`}
            >
              <TenantBrandMark
                name={tenantName}
                logoUrl={tenantLogoUrl}
                collapsed
              />
            </Link></Tooltip>
          ) : (
            <Link
              href="/"
              onClick={handleNavigate}
              className="min-w-0 rounded-md transition hover:opacity-80"
              aria-label={`${tenantName} — Panel de Administración — Inicio`}
            >
              <TenantBrandMark name={tenantName} logoUrl={tenantLogoUrl} />
            </Link>
          )}
        </div>

        <nav className="flex-1 overflow-x-hidden overflow-y-auto px-2 py-3">
          {user.role === "SUPER_ADMIN" && !isCollapsed ? (
            <div className="mb-4 px-1 md:hidden">
              <TenantSwitcher
                user={user}
                activeTenantId={activeTenantId}
                tenantOptions={tenantOptions}
                 compact
              />
            </div>
          ) : null}

          {getVisibleNavigation(navContext).map((section, idx) => (
            <div key={section.id} className={idx > 0 ? "mt-3" : ""}>
              {!isCollapsed ? (
                <div className="flex h-8 items-center px-2 text-xs font-medium text-sidebar-muted">
                  {section.label}
                </div>
              ) : (
                idx > 0 && <div className="mb-2 h-px bg-sidebar-border" />
              )}

              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  if (!isNavItemVisible(item, navContext)) return null;

                  return isCollapsed ? (
                    <CollapsedItem
                      key={item.id}
                      item={item}
                      pathname={pathname}
                      onNavigate={handleNavigate}
                      onSignOut={handleSignOut}
                    />
                  ) : (
                    <NavLinkRow
                      key={item.id}
                      item={item}
                      pathname={pathname}
                      onNavigate={handleNavigate}
                      onSignOut={handleSignOut}
                    />
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-2">
          <Tooltip content={isCollapsed ? `${user.name} · Mi perfil` : ""}><Link
            href="/configuracion/perfil"
            onClick={handleNavigate}
            className={cn(
              "flex items-center gap-2 rounded-md p-1.5 text-xs transition-colors hover:bg-sidebar-accent",
              isCollapsed && "justify-center",
            )}
            aria-label={isCollapsed ? `${user.name} · Mi perfil` : undefined}
          >
            <UserAvatar
              name={user.name}
              avatarUrl={user.avatarUrl}
              seed={user.id}
              size="sm"
            />
            {!isCollapsed && (
              <span className="min-w-0">
                <span className="block truncate font-medium">{user.name}</span>
                <span className="block truncate text-sidebar-muted">
                  {user.email}
                </span>
              </span>
            )}
          </Link></Tooltip>
        </div>
      </aside>
    </>
  );
}
