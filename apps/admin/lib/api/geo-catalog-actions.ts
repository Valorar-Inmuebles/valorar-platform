"use server";

import { requireSuperAdminSession } from "@/lib/auth/require-super-admin";
import { listGeoCatalogOptions, getGeoCatalogImpact, createGeoCatalog, updateGeoCatalog, type CreateCatalogPayload, type UpdateCatalogPayload } from "@/lib/api/geo-catalog";
import type { CatalogLevel } from "@/lib/api/types/geo-catalog";
import { redirect } from "next/navigation";

export async function geoCatalogOptionsAction(level: CatalogLevel, parentId: string, q: string) {
  const session = await requireSuperAdminSession();
  if (session.user.tenantId !== null) redirect("/");
  if (parentId.length > 100 || q.length > 100) return [];
  return listGeoCatalogOptions(level, parentId, q);
}

export async function geoCatalogImpactAction(level: CatalogLevel, id: string) {
  const session = await requireSuperAdminSession();
  if (session.user.tenantId !== null) redirect("/");
  if (!id || id.length > 100) throw new Error("Identificador inválido");
  return getGeoCatalogImpact(level, id);
}

function editable(level: CatalogLevel) {
  if (level !== 'localities' && level !== 'neighborhoods' && level !== 'subneighborhoods') throw new Error('Nivel no editable');
}

export async function geoCatalogCreateAction(level: CatalogLevel, payload: CreateCatalogPayload) {
  const session = await requireSuperAdminSession();
  if (session.user.tenantId !== null) redirect('/');
  editable(level);
  return createGeoCatalog(level, payload);
}

export async function geoCatalogUpdateAction(level: CatalogLevel, id: string, payload: UpdateCatalogPayload) {
  const session = await requireSuperAdminSession();
  if (session.user.tenantId !== null) redirect('/');
  editable(level);
  return updateGeoCatalog(level, id, payload);
}
