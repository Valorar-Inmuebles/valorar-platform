"use server";

import { getSession } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/client";
import { mapUnknownError } from "@/lib/api/error-map";
import { catalogImpact, createCatalog, updateCatalog } from "./real-estate-catalog";
import { CATALOG_SECTIONS, type Section, type CatalogPayload } from "./real-estate-catalog-types";

export type CatalogActionResult<T> = { ok: true; value: T } | { ok: false; message: string; status?: number };

function failure(error: unknown): CatalogActionResult<never> {
  if (error instanceof ApiError && error.status === 403 && error.message.includes("RealData es un entorno visual de sólo lectura")) {
    return { ok: false, status: 403, message: "El catálogo está en modo de solo lectura. No se guardó ningún cambio. Solicitá habilitar una UAT de escritura antes de reintentar." };
  }
  if (error instanceof ApiError && error.status >= 500) {
    return { ok: false, status: error.status, message: "No se pudo guardar el catálogo. No reintentes el alta hasta comprobar si el registro aparece en el listado." };
  }
  return { ok: false, status: error instanceof ApiError ? error.status : undefined, message: mapUnknownError(error) };
}

async function authorize(section: Section) {
  const session = await getSession();
  if (!session) throw new Error("Tu sesión expiró. Volvé a iniciar sesión.");
  if (session.user.role !== "SUPER_ADMIN" || session.user.tenantId !== null || !CATALOG_SECTIONS.some(item => item.value === section) || section === "history") throw new Error("No tenés permiso para administrar este catálogo.");
}
export async function realEstateImpactAction(section: Section, id: string) {
  try {
    await authorize(section);
    if (!id || id.length > 100) throw new Error("Identificador inválido");
    return { ok: true as const, value: await catalogImpact(section, id) };
  } catch (error) { return failure(error); }
}
export async function realEstateCreateAction(section: Section, payload: CatalogPayload) {
  try {
    await authorize(section);
    return { ok: true as const, value: await createCatalog(section, payload) };
  } catch (error) { return failure(error); }
}
export async function realEstateUpdateAction(section: Section, id: string, payload: CatalogPayload) {
  try {
    await authorize(section);
    if (!id || id.length > 100) throw new Error("Identificador inválido");
    return { ok: true as const, value: await updateCatalog(section, id, payload) };
  } catch (error) { return failure(error); }
}
