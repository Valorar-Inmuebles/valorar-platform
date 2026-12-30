"use client";

import { useCallback, useMemo, useState } from "react";
import { SearchCombobox, type SearchComboboxOption } from "@repo/ui/search-combobox";
import { ConfirmModal } from "@repo/ui/modal";
import { useToast } from "@repo/ui/toast";
import type { PlatformTenantOption } from "@/lib/api/types/platform-tenant";
import type { AuthUser } from "@/lib/auth/types";

type TenantSwitcherProps = {
  user: AuthUser;
  activeTenantId: string | null;
  tenantOptions: PlatformTenantOption[];
  compact?: boolean;
};

export function TenantSwitcher({ user, activeTenantId, tenantOptions, compact = false }: TenantSwitcherProps) {
  const { toast } = useToast();
  const [target, setTarget] = useState<SearchComboboxOption | null>(null);
  const [saving, setSaving] = useState(false);
  const options = useMemo(() => tenantOptions.filter(option => option.status === "ACTIVE").map(option => ({ value: option.id, label: option.name, description: option.slug })), [tenantOptions]);
  const selected = options.find(option => option.value === activeTenantId) ?? null;
  const loadOptions = useCallback(async (query: string, signal: AbortSignal) => {
    if (signal.aborted) return [];
    const term = query.trim().toLocaleLowerCase("es");
    return options.filter(option => `${option.label} ${option.description ?? ""}`.toLocaleLowerCase("es").includes(term));
  }, [options]);

  if (user.role !== "SUPER_ADMIN") return null;

  async function apply() {
    if (!target || saving) return;
    setSaving(true);
    try {
      const response = await fetch("/api/auth/active-tenant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: target.value === "global" ? null : target.value }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { message?: string };
        throw new Error(body.message ?? "No se pudo cambiar de contexto.");
      }
      setTarget(null);
      // A full navigation discards client-side data and prefetched RSC payloads from the previous tenant.
      window.location.assign(target.value === "global" ? "/plataforma/tenants" : "/");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Error de conexión al cambiar de contexto."); }
    finally { setSaving(false); }
  }

  return <div className={`min-w-0 ${compact ? "w-full" : "w-full max-w-sm"}`}>
    <div className={`relative ${activeTenantId ? "rounded-lg ring-1 ring-amber-300/70" : ""}`}>
      <label htmlFor={compact ? "tenant-switcher-header" : "tenant-switcher-mobile"} className="sr-only">Contexto de administración</label>
      <SearchCombobox className="[&_input]:pl-9 [&_input]:pr-8" id={compact ? "tenant-switcher-header" : "tenant-switcher-mobile"} value={selected} onChange={option => { if (option && option.value !== activeTenantId) setTarget(option); }} loadOptions={loadOptions} minQueryLength={0} debounceMs={0} disabled={saving} clearable={false} placeholder="Seleccionar inmobiliaria" searchPlaceholder="Buscar inmobiliaria" emptyMessage="No hay inmobiliarias que coincidan" />
      <span aria-hidden="true" className="pointer-events-none absolute left-3 top-2 text-muted"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4"><path d="M3 21V7l9-4 9 4v14M3 21h18M8 10h2m4 0h2m-8 4h2m4 0h2m-5 7v-4h4v4" /></svg></span>
      <span aria-hidden="true" className="pointer-events-none absolute right-3 top-2 text-muted"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4"><path d="m6 9 6 6 6-6" /></svg></span>
    </div>
    {activeTenantId && <button type="button" className="mt-1 text-xs font-medium text-amber-800 hover:underline" onClick={() => setTarget({ value: "global", label: "Plataforma global" })}>Volver a plataforma global</button>}
    <ConfirmModal open={target !== null} onClose={() => setTarget(null)} title={target?.value === "global" ? "Volver a plataforma global" : "Cambiar de inmobiliaria"} description={target?.value === "global" ? "Dejarás de actuar en el contexto de una inmobiliaria. La sesión de superadministrador permanece activa." : `Vas a administrar ${target?.label ?? "otra inmobiliaria"}. Se actualizará el contexto de la sesión.`} confirmLabel="Confirmar cambio" loading={saving} onConfirm={() => void apply()} />
  </div>;
}
