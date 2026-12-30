"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

export type BreadcrumbItem = { label: string; href?: string };
type Published = { pathname: string; items: BreadcrumbItem[]; source: string };
const Context = createContext<{
  published: Published | null;
  setPublished: Dispatch<SetStateAction<Published | null>>;
} | null>(null);

export function HeaderBreadcrumbProvider({ children }: { children: ReactNode }) {
  const [published, setPublished] = useState<Published | null>(null);
  const value = useMemo(() => ({ published, setPublished }), [published]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function PublishBreadcrumbs({ items, source = "page" }: { items: BreadcrumbItem[]; source?: string }) {
  const pathname = usePathname();
  const setPublished = useContext(Context)?.setPublished;
  const key = JSON.stringify(items);
  useEffect(() => {
    const value = { pathname, items: JSON.parse(key) as BreadcrumbItem[], source };
    setPublished?.(value);
    return () => setPublished?.((current) => current?.source === source && current.pathname === pathname ? null : current);
  // The serialized items avoid a state update on every render of a server component.
  }, [setPublished, key, pathname, source]);
  return null;
}

const LABELS: Record<string, string> = {
  alquileres: "Alquileres", contratos: "Contratos", vencimientos: "Vencimientos",
  comunicaciones: "Comunicaciones", configuracion: "Configuración", crear: "Nuevo",
  editar: "Editar", renovar: "Renovar", propiedades: "Propiedades",
  emprendimientos: "Emprendimientos", plataforma: "Plataforma", tenants: "Tenants",
  usuarios: "Usuarios", roles: "Roles", perfil: "Perfil", preferencias: "Preferencias",
  organizacion: "Organización", "conceptos-alquiler": "Conceptos de alquiler",
  imagenes: "Imágenes", caracteristicas: "Características", publicaciones: "Comercialización",
  precios: "Precios", tipologias: "Tipologías", eliminacion: "Eliminación",
};

export function HeaderBreadcrumbs() {
  const pathname = usePathname();
  const { published } = useContext(Context)!;
  const segments = pathname.split("/").filter(Boolean);
  const fallback: BreadcrumbItem[] = [{ label: "Inicio", href: "/" }, ...segments.map((segment, index) => ({
    label: LABELS[segment] ?? "Detalle",
    href: segment === "plataforma" ? "/plataforma/tenants" : `/${segments.slice(0, index + 1).join("/")}`,
  }))];
  const detailSuffix = published?.source.endsWith("-detail") ? segments.slice(2) : [];
  const items = published?.pathname === pathname
    ? [...published.items, ...detailSuffix.map((segment, index) => ({
        label: LABELS[segment] ?? "Detalle",
        href: `/${segments.slice(0, index + 3).join("/")}`,
      }))]
    : fallback;
  return <nav aria-label="Ruta de navegación" className="min-w-0 overflow-hidden text-xs text-muted">
    <ol className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap">
      {items.map((item, index) => <li key={`${index}-${item.label}`} className="flex min-w-0 items-center gap-1.5">
        {index > 0 && <span aria-hidden="true">/</span>}
        {item.href && index < items.length - 1
          ? <Link href={item.href} prefetch={false} className="truncate hover:text-foreground">{item.label}</Link>
          : <span aria-current={index === items.length - 1 ? "page" : undefined} className="truncate font-medium text-foreground">{item.label}</span>}
      </li>)}
    </ol>
  </nav>;
}
