import type {
  PropertyDeletionOperationSummary,
  PropertyDeletionReview,
} from "@repo/shared-types";

const reasons: Record<string, string> = {
  CAPABILITY_DISABLED: "La inmobiliaria no tiene habilitado este permiso.",
  PROPERTY_ACTIVE: "Archivá la propiedad antes de solicitar su eliminación.",
  HAS_LINKED_CONTRACTS: "Existen contratos vinculados a esta propiedad.",
  HISTORICAL_CONTRACTS:
    "La propiedad tiene antecedentes contractuales que impiden eliminarla.",
  HISTORY_UNVERIFIED:
    "No se pudo acreditar la cobertura del historial contractual.",
  OWNERSHIP_UNVERIFIED:
    "La titularidad de las imágenes o el asentamiento de sus cargas no está acreditado.",
  INVALID_MANIFEST:
    "No se pudo verificar el conjunto de datos e imágenes asociados.",
  TENANT_INTEGRITY:
    "Existen referencias inconsistentes que requieren revisión técnica.",
  OPERATION_PENDING: "Ya existe una operación preparada para esta propiedad.",
  IDENTITY_UNVERIFIED: "Las reservas de identidad requieren revisión técnica.",
  WEB_UNVERIFIED: "No hay destinos web acreditados para verificar la retirada.",
};
export function deletionReason(reason: string) {
  return (
    reasons[reason] ??
    "La revisión detectó un bloqueo que requiere atención técnica."
  );
}
export function deletionStage(op: PropertyDeletionOperationSummary): string {
  if (op.state === "COMPLETED") return "Completada";
  if (op.state === "ABORTED") return "Cancelada";
  if (op.state === "FAILED") return "Error recuperable";
  if (op.state === "PREPARED") return "Preparada";
  if (op.storageState === "SUCCEEDED") return "Invalidación Web";
  if (op.state === "DB_DELETED") return "Eliminación de DB confirmada";
  return "Limpieza de storage";
}
export function canConfirmDeletion(
  review: PropertyDeletionReview | null,
  confirmation: string,
) {
  return (
    !!review &&
    review.eligible &&
    review.reasons.length === 0 &&
    Boolean(review.executionAvailable) &&
    confirmation === "ELIMINAR"
  );
}

/** E3 gate blocks execution, not the reversible PREPARED request. */
export function canRequestDeletion(
  review: PropertyDeletionReview | null,
  confirmation: string,
) {
  return (
    !!review &&
    review.eligible &&
    review.reasons.length === 0 &&
    (!review.latestOperation ||
      review.latestOperation.state === "ABORTED" ||
      review.latestOperation.state === "COMPLETED") &&
    confirmation === "ELIMINAR"
  );
}
