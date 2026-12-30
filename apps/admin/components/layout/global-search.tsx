"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AdminIconButton } from "@/components/shared/admin-icon-button";
import { Tooltip } from "@repo/ui/tooltip";
import type { AuthUser } from "@/lib/auth/types";

type Result = { id: string; label: string; detail: string; href: string };
type SearchResults = { properties: Result[]; contracts: Result[] };

export function GlobalSearch({ user, activeTenantId }: { user: AuthUser; activeTenantId: string | null }) {
  const allowed = user.permissions.includes("property.read") || user.permissions.includes("rental.read");
  const tenantReady = user.role !== "SUPER_ADMIN" || Boolean(activeTenantId);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [selected, setSelected] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const sequence = useRef(0);
  const items = [...(results?.properties ?? []), ...(results?.contracts ?? [])];

  useEffect(() => { setOpen(false); setQuery(""); setResults(null); }, [pathname, activeTenantId]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    const value = query.trim();
    const requestId = ++sequence.current;
    if (!open || !tenantReady || value.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("loading");
      try {
        const response = await fetch(`/api/global-search?q=${encodeURIComponent(value)}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Search failed");
        const data = await response.json() as SearchResults;
        if (sequence.current === requestId) { setResults(data); setSelected(-1); setStatus("idle"); }
      } catch {
        if (!controller.signal.aborted && sequence.current === requestId) { setStatus("error"); setResults(null); }
      }
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, query, tenantReady, activeTenantId]);

  if (!allowed) return null;
  return <div ref={container} className="relative shrink-0">
    {open ? <div className="flex w-[min(18rem,calc(100vw-12rem))] items-center gap-1 rounded-md border border-border bg-white px-2">
      <input ref={input} autoFocus type="search" value={query} placeholder="Buscar propiedades o contratos" aria-label="Buscar propiedades o contratos" aria-controls="admin-global-search-results" aria-expanded={query.trim().length >= 2} aria-activedescendant={selected >= 0 ? `global-result-${selected}` : undefined} role="combobox" autoComplete="off"
        className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none"
        onChange={(event) => { setQuery(event.target.value); setResults(null); setStatus("idle"); setSelected(-1); }}
        onKeyDown={(event) => {
          if (event.key === "Escape") { setOpen(false); event.stopPropagation(); }
          if (event.key === "ArrowDown" && items.length) { event.preventDefault(); setSelected((index) => (index + 1) % items.length); }
          if (event.key === "ArrowUp" && items.length) { event.preventDefault(); setSelected((index) => (index - 1 + items.length) % items.length); }
          if (event.key === "Enter" && selected >= 0 && items[selected]) { event.preventDefault(); setOpen(false); router.push(items[selected].href); }
        }} />
      <Tooltip content="Cerrar búsqueda"><button type="button" aria-label="Cerrar búsqueda" className="text-muted" onClick={() => setOpen(false)}>×</button></Tooltip>
    </div> : <AdminIconButton variant="ghost" label="Buscar propiedades y contratos" icon={<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg>} onClick={() => { setOpen(true); requestAnimationFrame(() => input.current?.focus()); }} />}
    {open && query.trim().length >= 2 && <div id="admin-global-search-results" role="listbox" aria-label="Resultados de búsqueda" data-admin-floating-align="end" className="admin-v2-options absolute right-0 top-full z-50 mt-2 max-h-80 w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-border bg-white p-2 shadow-lg">
      {!tenantReady ? <p className="p-3 text-sm text-muted">Seleccioná un tenant para buscar.</p> : status === "loading" ? <p role="status" className="p-3 text-sm text-muted">Buscando…</p> : status === "error" ? <p role="alert" className="p-3 text-sm text-red-700">No se pudo completar la búsqueda.</p> : results && items.length === 0 ? <p className="p-3 text-sm text-muted">Sin resultados.</p> : results ? <>
        {([ ["Propiedades", results.properties], ["Contratos de alquiler", results.contracts] ] as const).map(([heading, group]) => group.length > 0 && <div key={heading} className="py-1"><p className="px-2 py-1 text-xs font-medium text-muted">{heading}</p>{group.map((item) => { const index = items.indexOf(item); return <Link key={item.id} id={`global-result-${index}`} role="option" aria-selected={selected === index} href={item.href} prefetch={false} onClick={() => setOpen(false)} className="block rounded-md px-2 py-2 text-sm hover:bg-surface-alt aria-selected:bg-surface-alt"><span className="block truncate font-medium">{item.label}</span><span className="block truncate text-xs text-muted">{item.detail}</span></Link>; })}</div>)}
      </> : null}
    </div>}
  </div>;
}
