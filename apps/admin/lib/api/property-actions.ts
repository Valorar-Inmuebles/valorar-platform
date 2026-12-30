"use server";

import { revalidatePath } from "next/cache";
import { mapUnknownError } from "@/lib/api/error-map";
import {
  archiveProperty,
  createProperty,
  updateProperty,
} from "@/lib/api/property";
import type {
  CreatePropertyPayload,
  UpdatePropertyPayload,
} from "@/lib/api/types/property";
import { getPropertyDetailContext } from "@/lib/api/property-detail-context";
import { ApiError } from "@/lib/api/client";

export type PropertyActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string; retrySafe?: boolean };

function toActionError(error: unknown): PropertyActionResult {
  return { ok: false, error: mapUnknownError(error) };
}

export async function createPropertyAction(
  payload: CreatePropertyPayload,
): Promise<PropertyActionResult> {
  try {
    const property = await createProperty(payload);
    revalidatePath("/propiedades");
    return { ok: true, id: property.id };
  } catch (error) {
    return { ok: false, error: mapUnknownError(error), retrySafe: error instanceof ApiError &&
      error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status) };
  }
}

/** Reconcile an interrupted draft save before retrying its independent writes. */
export async function readPropertyDraftProgressAction(id: string) {
  try {
    const context = await getPropertyDetailContext(id);
    return {
      ok: true as const,
      operations: context.operations.map(({ listing, prices }) => ({
        id: listing.id,
        listingType: listing.listingType,
        status: listing.status,
        prices: prices.map((price) => ({ id: price.id, currency: price.currency, amount: price.amount, label: price.label, isPrimary: price.isPrimary })),
      })),
    };
  } catch (error) {
    return { ok: false as const, error: mapUnknownError(error) };
  }
}

export async function updatePropertyAction(
  id: string,
  payload: UpdatePropertyPayload,
): Promise<PropertyActionResult> {
  try {
    await updateProperty(id, payload);
    revalidatePath("/propiedades");
    revalidatePath(`/propiedades/${id}`);
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}

export async function archivePropertyAction(
  id: string,
): Promise<PropertyActionResult> {
  try {
    await archiveProperty(id);
    revalidatePath("/propiedades");
    revalidatePath(`/propiedades/${id}`);
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}

export async function restorePropertyAction(
  id: string,
): Promise<PropertyActionResult> {
  try {
    await updateProperty(id, { isActive: true });
    revalidatePath("/propiedades");
    revalidatePath(`/propiedades/${id}`);
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}
