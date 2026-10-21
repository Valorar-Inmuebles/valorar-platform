"use server";

import type {
  PropertyDeletionConfiguration,
  PropertyDeletionReview,
  PropertyDeletionOperationSummary,
  UpdatePropertyDeletionCapability,
} from "@repo/shared-types";
import { apiFetch, ApiError } from "./client";
import { mapUnknownError } from "./error-map";
import { requireSuperAdminSession } from "../auth/require-super-admin";

export async function readDeletionConfiguration(tenantId: string) {
  try {
    await requireSuperAdminSession();
    const data = await apiFetch<PropertyDeletionConfiguration>(
      `/platform/tenants/${encodeURIComponent(tenantId)}/property-permanent-deletion`,
      { cache: "no-store" },
    );
    return { ok: true as const, data };
  } catch (error) {
    return { ok: false as const, message: mapUnknownError(error) };
  }
}
export async function updateDeletionConfiguration(
  tenantId: string,
  payload: UpdatePropertyDeletionCapability,
) {
  try {
    await requireSuperAdminSession();
    const data = await apiFetch<PropertyDeletionConfiguration>(
      `/platform/tenants/${encodeURIComponent(tenantId)}/property-permanent-deletion`,
      { method: "PATCH", body: JSON.stringify(payload), cache: "no-store" },
    );
    return { ok: true as const, data };
  } catch (error) {
    return {
      ok: false as const,
      message:
        error instanceof ApiError && error.status === 409
          ? "La configuración cambió. Actualizá el estado antes de confirmar nuevamente."
          : mapUnknownError(error),
    };
  }
}
export async function readDeletionReview(propertyId: string) {
  try {
    return {
      ok: true as const,
      data: await apiFetch<PropertyDeletionReview>(
        `/properties/${encodeURIComponent(propertyId)}/permanent-deletion-review`,
        { cache: "no-store" },
      ),
    };
  } catch (error) {
    return { ok: false as const, message: mapUnknownError(error) };
  }
}
export async function readDeletionOperation(operationId: string) {
  try {
    return {
      ok: true as const,
      data: await apiFetch<PropertyDeletionOperationSummary>(
        `/properties/permanent-deletion-operations/${encodeURIComponent(operationId)}`,
        { cache: "no-store" },
      ),
    };
  } catch (error) {
    return { ok: false as const, message: mapUnknownError(error) };
  }
}

export async function requestPropertyDeletion(
  propertyId: string,
  idempotencyKey: string,
  confirmation: string,
) {
  try {
    const data = await apiFetch<PropertyDeletionOperationSummary>(
      `/properties/${encodeURIComponent(propertyId)}/permanent-deletion-request`,
      {
        method: "POST",
        body: JSON.stringify({ idempotencyKey, confirmation }),
        cache: "no-store",
      },
    );
    // Keep the durable operation even if the execution response is ambiguous.
    // Replaying preparation uses the same idempotency key and never creates a
    // second operation. Do not execute terminal or post-commit operations again.
    if (data.state !== "PREPARED" || data.dbDeletedAt) {
      return { ok: true as const, data, executionError: null };
    }
    try {
      const executed = await apiFetch<PropertyDeletionOperationSummary>(
        `/properties/permanent-deletion-operations/${encodeURIComponent(data.id)}/execute`,
        {
          method: "POST",
          body: JSON.stringify({ confirmation }),
          cache: "no-store",
        },
      );
      return { ok: true as const, data: executed, executionError: null };
    } catch (error) {
      const blocked =
        error instanceof ApiError &&
        error.status === 409 &&
        typeof error.body === "object" &&
        error.body !== null &&
        "code" in error.body &&
        error.body.code === "E3_NOT_READY";
      return {
        ok: true as const,
        data,
        executionError: blocked
          ? "Solicitud registrada. La eliminación sigue bloqueada por la acreditación técnica pendiente."
          : "Solicitud registrada. No se pudo confirmar la ejecución; consultá el seguimiento antes de reintentar.",
      };
    }
  } catch (error) {
    return { ok: false as const, message: mapUnknownError(error) };
  }
}

export async function abortPropertyDeletion(operationId: string) {
  try {
    const data = await apiFetch<PropertyDeletionOperationSummary>(
      `/properties/permanent-deletion-operations/${encodeURIComponent(operationId)}/abort`,
      { method: "POST", cache: "no-store" },
    );
    return { ok: true as const, data };
  } catch (error) {
    return { ok: false as const, message: mapUnknownError(error) };
  }
}
