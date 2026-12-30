import Link from "next/link";
import { DashboardAttentionAlertsPanel } from "@/components/dashboard/dashboard-attention-alerts-panel";
import { DashboardCatalogHealthGrid } from "@/components/dashboard/dashboard-catalog-health-grid";
import { DashboardKpiGrid } from "@/components/dashboard/dashboard-kpi-grid";
import { DashboardQuickActions } from "@/components/dashboard/dashboard-quick-actions";
import { DashboardRecentActivity } from "@/components/dashboard/dashboard-recent-activity";
import { ApiErrorPanel } from "@/components/shared/api-error-panel";
import { PageShell } from "@/components/shared/page-shell";
import { SuperAdminTenantEmptyState } from "@/components/shared/super-admin-tenant-empty-state";
import { mapUnknownError } from "@/lib/api/error-map";
import { getDashboardSummary } from "@/lib/api/dashboard";
import { resolveActiveTenantGate } from "@/lib/auth/require-active-tenant";
import { getActiveTenantId } from "@/lib/auth/active-tenant";
import { getSession } from "@/lib/auth/session";

export default async function DashboardHomePage() {
  const [session, activeTenantId] = await Promise.all([
    getSession(),
    getActiveTenantId(),
  ]);

  if (!session) {
    return null;
  }

  const tenantGate = resolveActiveTenantGate(session.user, activeTenantId);

  if (!tenantGate.ok) {
    return (
      <PageShell title="Inicio">
        <SuperAdminTenantEmptyState />
      </PageShell>
    );
  }

  let summary;
  let errorMessage: string | null = null;

  try {
    summary = await getDashboardSummary();
  } catch (error) {
    errorMessage = mapUnknownError(error);
  }

  const pendingAttention =
    summary &&
    Object.values(summary.attentionAlerts).reduce(
      (total, count) => total + count,
      0,
    );

  return (
    <PageShell
      title="Inicio"
      actions={
        <Link
          href="/propiedades/crear"
          className="admin-v2-action-primary inline-flex h-8 items-center rounded-md px-3 text-xs font-medium transition hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Nueva propiedad
        </Link>
      }
    >
      <div className="admin-v2-dashboard">
        {errorMessage ? (
          <ApiErrorPanel message={errorMessage} />
        ) : summary ? (
          <div className="space-y-5">
            <section className="space-y-3">
              <div>
                <p className="text-sm text-muted">
                  Hola {session.user.name}.{" "}
                  {pendingAttention
                    ? `${pendingAttention} alerta${pendingAttention === 1 ? "" : "s"} requieren atención.`
                    : "Tu catálogo está al día."}
                </p>
              </div>
              <DashboardKpiGrid kpis={summary.kpis} />
            </section>

            <DashboardCatalogHealthGrid catalogHealth={summary.catalogHealth} />

            <div className="grid items-stretch gap-4 lg:grid-cols-2">
              <DashboardAttentionAlertsPanel alerts={summary.attentionAlerts} />
              <DashboardRecentActivity items={summary.recentActivity} />
            </div>

            <DashboardQuickActions />

            {/*
            Future metrics row (Leads, Visitas, Consultas, Agentes, Analytics)
            will slot below Quick Actions without changing the grid above.
          */}
          </div>
        ) : null}
      </div>
    </PageShell>
  );
}
