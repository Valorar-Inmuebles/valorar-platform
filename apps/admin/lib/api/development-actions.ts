"use server";

import { revalidatePath } from "next/cache";
import { mapUnknownError } from "@/lib/api/error-map";
import { ApiError } from "@/lib/api/client";
import {
  archiveDevelopment,
  createDevelopment,
  updateDevelopment,
  decideDevelopmentPublication,
} from "@/lib/api/development";
import { getDevelopment } from "@/lib/api/development";
import { listDevelopmentImages } from "@/lib/api/development-image";
import type { UpdateDevelopmentPayload } from "@/lib/api/types/development";
import type { CreateDevelopmentPayload } from "@/lib/api/types/development";

export type DevelopmentActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string; field?: "countryId" | "provinceId" | "departmentId" | "localityId" | "neighborhoodId" | "subNeighborhoodId" };

function toActionError(error: unknown): DevelopmentActionResult {
  if (error instanceof ApiError) {
    const raw = typeof error.body === "object" && error.body && "message" in error.body
      ? String(error.body.message) : error.message;
    const field = raw.includes("provinceId and localityId are required") ? "localityId"
      : raw.includes("countryId must") ? "countryId"
      : raw.includes("neighborhoodId must") ? "neighborhoodId"
      : raw.includes("Subbarrio") ? "subNeighborhoodId"
      : raw.includes("Department must") || raw.includes("selected department") ? "departmentId"
      : raw.includes("localityId must") ? "localityId"
      : raw.includes("Province with id") ? "provinceId" : undefined;
    if (field) return { ok: false, error: mapUnknownError(error), field };
  }
  return { ok: false, error: mapUnknownError(error) };
}

function revalidateDevelopmentPaths(developmentId?: string) {
  revalidatePath("/emprendimientos");
  if (developmentId) {
    revalidatePath(`/emprendimientos/${developmentId}`);
    revalidatePath(`/emprendimientos/${developmentId}/comercializacion`);
    revalidatePath(`/emprendimientos/${developmentId}/caracteristicas`);
    revalidatePath(`/emprendimientos/${developmentId}/imagenes`);
    revalidatePath(`/emprendimientos/${developmentId}/tipologias`);
  }
}

export async function createDevelopmentAction(
  payload: CreateDevelopmentPayload,
): Promise<DevelopmentActionResult> {
  try {
    const development = await createDevelopment(payload);
    revalidateDevelopmentPaths(development.id);
    return { ok: true, id: development.id };
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateDevelopmentAction(
  id: string,
  payload: UpdateDevelopmentPayload,
): Promise<DevelopmentActionResult> {
  try {
    await updateDevelopment(id, payload);
    revalidateDevelopmentPaths(id);
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}

export async function archiveDevelopmentAction(
  id: string,
): Promise<DevelopmentActionResult> {
  try {
    await archiveDevelopment(id);
    revalidateDevelopmentPaths(id);
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}

export async function restoreDevelopmentAction(
  id: string,
): Promise<DevelopmentActionResult> {
  try {
    await updateDevelopment(id, { isActive: true });
    revalidateDevelopmentPaths(id);
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}

export async function decideDevelopmentPublicationAction(id: string, enabled: boolean): Promise<DevelopmentActionResult> {
  try {
    await decideDevelopmentPublication(id, enabled);
    revalidateDevelopmentPaths(id);
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}

export async function readDevelopmentPublicationAction(id: string): Promise<
  | { ok: true; development: Awaited<ReturnType<typeof getDevelopment>>; hasCoverImage: boolean }
  | { ok: false; error: string }
> {
  try {
    const [development, images] = await Promise.all([getDevelopment(id), listDevelopmentImages(id)]);
    return { ok: true, development, hasCoverImage: images.some(image => image.isCover) };
  } catch (error) {
    return { ok: false, error: mapUnknownError(error) };
  }
}
