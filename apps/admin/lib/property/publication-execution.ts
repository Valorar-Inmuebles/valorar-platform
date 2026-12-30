import type { PublicationFacts } from "./property-publication";
import { publicationRows } from "./property-publication";

export type PublicationChange = { listingId: string; enabled: boolean };
export type PublicationOutcome = PublicationChange & {
  status: "updated" | "unchanged" | "blocked" | "failed" | "uncertain";
  message: string;
};

/** Per-listing writes are not atomic. Confirm each result by re-reading the API. */
export async function executePublicationChanges(
  initial: PublicationFacts,
  changes: PublicationChange[],
  mutate: (change: PublicationChange) => Promise<{ ok: boolean; error?: string }>,
  reload: () => Promise<PublicationFacts>,
): Promise<{ facts: PublicationFacts; outcomes: PublicationOutcome[] }> {
  let facts = initial;
  const outcomes: PublicationOutcome[] = [];
  for (const change of changes) {
    const row = publicationRows(facts).find(item => item.listing.id === change.listingId);
    if (!row) {
      outcomes.push({ ...change, status: "failed", message: "La comercialización ya no está disponible." });
      continue;
    }
    if (row.listing.publicationEnabled === change.enabled) {
      outcomes.push({ ...change, status: "unchanged", message: change.enabled ? "Ya estaba publicada." : "Ya estaba retirada." });
      continue;
    }
    if (change.enabled && !row.eligible) {
      outcomes.push({ ...change, status: "blocked", message: row.missing.map(check => check.message ?? check.label).join(" · ") });
      continue;
    }
    let request: { ok: boolean; error?: string };
    try {
      request = await mutate(change);
    } catch {
      request = { ok: false, error: "No se pudo confirmar la solicitud." };
    }
    try {
      facts = await reload();
      const current = publicationRows(facts).find(item => item.listing.id === change.listingId);
      const reached = current?.listing.publicationEnabled === change.enabled &&
        (!change.enabled || current.visible);
      outcomes.push({ ...change,
        status: reached ? "updated" : "failed",
        message: reached
          ? change.enabled ? "Publicada." : "Retirada."
          : request.error ?? (change.enabled ? "No se confirmó la publicación." : "No se confirmó la retirada."),
      });
    } catch {
      outcomes.push({ ...change, status: "uncertain", message: "No se pudo comprobar el resultado. Recargá antes de reintentar." });
      break; // Avoid subsequent writes when the actual state is unknown.
    }
  }
  return { facts, outcomes };
}
