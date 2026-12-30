import { NextResponse } from "next/server";
import { getPropertyList } from "@/lib/api/property-list";
import { listRentalContracts } from "@/lib/api/rental";
import { getSession } from "@/lib/auth/session";
import { getActiveTenantId } from "@/lib/auth/active-tenant";
import { resolveActiveTenantGate } from "@/lib/auth/require-active-tenant";
import { sessionHasPermission } from "@/lib/auth/types";
import { parsePropertyListQuery } from "@/lib/property/property-list-query";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sesión vencida" }, { status: 401 });
  const tenantId = await getActiveTenantId();
  if (!resolveActiveTenantGate(session.user, tenantId).ok) {
    return NextResponse.json({ error: "Seleccioná un tenant para buscar" }, { status: 403 });
  }
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > 160) {
    return NextResponse.json({ error: "Ingresá entre 2 y 160 caracteres" }, { status: 400 });
  }
  const propertyAllowed = sessionHasPermission(session.user, "property.read");
  const rentalAllowed = sessionHasPermission(session.user, "rental.read");
  if (!propertyAllowed && !rentalAllowed) {
    return NextResponse.json({ error: "Sin permisos de búsqueda" }, { status: 403 });
  }
  try {
    const [properties, contracts] = await Promise.all([
      propertyAllowed ? getPropertyList(parsePropertyListQuery({ search: query })) : null,
      rentalAllowed ? listRentalContracts({ search: query, page: 1, pageSize: 5 }) : null,
    ]);
    return NextResponse.json({
      properties: properties?.items.slice(0, 5).map((item) => ({
        id: item.id, label: item.title, detail: item.internalCode ?? "",
        href: `/propiedades/${encodeURIComponent(item.id)}`,
      })) ?? [],
      contracts: contracts?.items.map((item) => ({
        id: item.id, label: item.internalNumber,
        detail: `${item.propertyAddressSnapshot} · ${item.parties.find((party) => party.role === "RENTER")?.contact.name ?? "Sin inquilino"}`,
        href: `/alquileres/${encodeURIComponent(item.id)}`,
      })) ?? [],
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo completar la búsqueda" }, { status: 502 });
  }
}
