"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Modal, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@repo/ui/modal";
import { AdminCheckbox } from "@/components/shared/admin-checkbox";
import { getListingStatusLabel, getListingTypeLabel } from "@/lib/format/listing-labels";
import { formatPrice } from "@/lib/format/price";
import { readPropertyPublicationAction } from "@/lib/api/property-publication-actions";
import { updatePropertyListingAction } from "@/lib/api/property-listing-actions";
import { executePublicationChanges, type PublicationChange, type PublicationOutcome } from "@/lib/property/publication-execution";
import { publicationRows, type PublicationFacts } from "@/lib/property/property-publication";
import { clearInitialPublication, initialPublicationListingIds } from "@/lib/property/initial-publication-session";

type SaveBeforePublication = () => Promise<string | null>;
type PublicationContextValue = {
  registerSave: (handler: SaveBeforePublication) => () => void;
  setFormBusy: (busy: boolean) => void;
  open: (id?: string) => Promise<void>;
  busy: boolean;
  formBusy: boolean;
  visible: boolean | null;
};

const PublicationContext = createContext<PublicationContextValue | null>(null);

export function PropertyPublicationSaveRegistration({ onSave, busy = false }: { onSave: SaveBeforePublication; busy?: boolean }) {
  const context = useContext(PublicationContext);
  const registerSave = context?.registerSave;
  const setFormBusy = context?.setFormBusy;
  const callback = useRef(onSave);
  callback.current = onSave;
  useEffect(() => registerSave?.(() => callback.current()), [registerSave]);
  useEffect(() => {
    setFormBusy?.(busy);
    return () => setFormBusy?.(false);
  }, [setFormBusy, busy]);
  return null;
}

export function PropertyPublicationProvider({ propertyId, children }: { propertyId?: string; children?: ReactNode }) {
  const router = useRouter();
  const saveRef = useRef<SaveBeforePublication | null>(null);
  const busyRef = useRef(false);
  const formBusyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [formBusy, setFormBusyState] = useState(false);
  const [open, setOpen] = useState(false);
  const [facts, setFacts] = useState<PublicationFacts & { propertyId: string; slug: string; canEdit: boolean } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [withdrawTarget, setWithdrawTarget] = useState<"all" | string | null>(null);
  const [outcomes, setOutcomes] = useState<PublicationOutcome[]>([]);
  const [error, setError] = useState("");
  const [needsReload, setNeedsReload] = useState(false);
  const [visible, setVisible] = useState<boolean | null>(null);

  const registerSave = useCallback((handler: SaveBeforePublication) => {
    saveRef.current = handler;
    return () => { if (saveRef.current === handler) saveRef.current = null; };
  }, []);
  const setFormBusy = useCallback((value: boolean) => {
    formBusyRef.current = value;
    setFormBusyState(value);
  }, []);

  const load = useCallback(async (id: string) => {
    const result = await readPropertyPublicationAction(id);
    if (!result.ok) throw new Error(result.error);
    if (!result.data.canEdit) throw new Error("No tenés permiso para gestionar la publicación de esta propiedad.");
    return result.data;
  }, []);

  const openPublication = useCallback(async (id?: string) => {
    if (busyRef.current || formBusyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setOutcomes([]);
    setNeedsReload(false);
    setFacts(null);
    setSelected(new Set());
    try {
      // The form owns unsaved edits and the create/retry flow. Nothing publishes
      // until its full save has succeeded and a fresh server snapshot is loaded.
      const savedId = saveRef.current ? await saveRef.current() : (id ?? propertyId);
      if (!savedId) return;
      const next = await load(savedId);
      setFacts(next);
      const initialSelection = publicationRows(next, initialPublicationListingIds(savedId))
        .filter(row => row.preselected).map(row => row.listing.id);
      setSelected(new Set(initialSelection));
      // Images are added after the create save. Keep the one-time intent until
      // the first review with a cover; then consume it even for incomplete
      // operations so later repairs cannot silently select them.
      if (next.imageCount > 0 && next.hasCoverImage) clearInitialPublication(savedId);
      setVisible(publicationRows(next).some(row => row.visible));
      setOpen(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo comprobar la publicación. Reintentá.");
      setOpen(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [load, propertyId]);

  const apply = async (changes: PublicationChange[]) => {
    if (!facts || busyRef.current || changes.length === 0) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setOutcomes([]);
    try {
      const result = await executePublicationChanges(facts, changes,
        async change => updatePropertyListingAction(facts.propertyId, change.listingId,
          { publicationEnabled: change.enabled }, facts.slug),
        () => load(facts.propertyId));
      setFacts({ ...facts, ...result.facts });
      setOutcomes(result.outcomes);
      setNeedsReload(result.outcomes.some(outcome => outcome.status === "uncertain"));
      const rows = publicationRows(result.facts);
      setVisible(rows.some(row => row.visible));
      setSelected(current => new Set([...current].filter(id =>
        !result.outcomes.some(outcome => outcome.listingId === id && ["updated", "unchanged"].includes(outcome.status)))));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo comprobar el resultado. Recargá antes de reintentar.");
      setNeedsReload(true);
    } finally {
      setWithdrawTarget(null);
      busyRef.current = false;
      setBusy(false);
    }
  };

  const rows = facts ? publicationRows(facts) : [];
  const checkActualState = async () => {
    if (!facts || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const actual = await load(facts.propertyId);
      setFacts(actual);
      const actualRows = publicationRows(actual);
      setVisible(actualRows.some(row => row.visible));
      setSelected(current => new Set([...current].filter(id => actualRows.some(row =>
        row.listing.id === id && row.eligible && !row.listing.publicationEnabled))));
      setNeedsReload(false);
      setError("");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo comprobar el estado.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const enabled = rows.filter(row => row.listing.publicationEnabled);
  const selectedIds = [...selected].filter(id => rows.some(row => row.listing.id === id && row.eligible && !row.listing.publicationEnabled));
  const context: PublicationContextValue = { registerSave, setFormBusy, open: openPublication, busy, formBusy, visible };

  return <PublicationContext.Provider value={context}>
    {children}
    <Modal open={open} onClose={() => { if (!busy) { setOpen(false); setWithdrawTarget(null); } }} size="lg">
      <ModalHeader><ModalTitle>{withdrawTarget ? "Confirmar retirada de la web" : "Publicación de la propiedad"}</ModalTitle></ModalHeader>
      <ModalContent>
        {withdrawTarget ? <div className="space-y-3 text-sm">
          <p>{withdrawTarget === "all" ? "¿Retirar de la web todas las comercializaciones de esta propiedad?" :
            `¿Retirar de la web la operación de ${rows.find(row => row.listing.id === withdrawTarget)?.listing.listingType
              ? getListingTypeLabel(rows.find(row => row.listing.id === withdrawTarget)!.listing.listingType) : "la comercialización seleccionada"}?`}</p>
          <p className="text-muted">Los estados comerciales, precios y el archivo de la propiedad no cambian. Para volver a publicar, deberás decidirlo expresamente.</p>
        </div> : <div className="space-y-4">
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {facts && <>
            {!facts.propertyIsActive && <p role="status" className="text-sm">La propiedad está archivada. <Link className="text-primary underline" href={`/propiedades/${facts.propertyId}`} onClick={() => setOpen(false)}>Restaurala desde Datos generales</Link> para publicarla.</p>}
            {rows.length === 0 && <p role="status" className="text-sm">Agregá al menos una comercialización. <Link className="text-primary underline" href={`/propiedades/${facts.propertyId}?addCommercialization=1#comercializacion`} onClick={() => setOpen(false)}>Agregar comercialización</Link>.</p>}
            {facts.imageCount === 0 && <p role="status" className="text-sm">Faltan imágenes y una portada. <Link className="text-primary underline" href={`/propiedades/${facts.propertyId}/imagenes`} onClick={() => setOpen(false)}>Ir a Imágenes</Link>.</p>}
            {facts.imageCount > 0 && !facts.hasCoverImage && <p role="status" className="text-sm">Falta definir una portada. <Link className="text-primary underline" href={`/propiedades/${facts.propertyId}/imagenes`} onClick={() => setOpen(false)}>Ir a Imágenes</Link>.</p>}
            {rows.length > 0 && <p className="text-sm text-muted">Elegí sólo las operaciones que querés publicar. Las ya retiradas no se preseleccionan.</p>}
            <div className="space-y-2">{rows.map(row => {
              const primary = row.prices.find(price => price.isPrimary);
              return <div key={row.listing.id} className="rounded-lg border border-border bg-surface p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold">{getListingTypeLabel(row.listing.listingType)} · {getListingStatusLabel(row.listing.status, row.listing.listingType)}</p>
                    <p className="text-muted">{primary ? formatPrice(primary.amount, primary.currency) : "Sin precio principal"}</p>
                    <Badge variant={row.visible ? "success" : "neutral"} className="admin-badge-sm">{row.visible ? "Visible en web" : "No visible en web"}</Badge>
                    {row.missing.length > 0 && <ul className="list-disc pl-5 text-amber-800">{row.missing.map(check => <li key={check.key}>{check.message ?? check.label}</li>)}</ul>}
                    {!row.eligible && <Link className="text-primary underline" href={row.missing.some(check => ["has-image", "cover-image"].includes(check.key))
                      ? `/propiedades/${facts.propertyId}/imagenes` : `/propiedades/${facts.propertyId}#comercializacion`}
                      onClick={() => setOpen(false)}>Completar requisitos</Link>}
                  </div>
                  {row.listing.publicationEnabled ? <Button type="button" size="sm" variant="secondary" disabled={busy}
                    onClick={() => setWithdrawTarget(row.listing.id)}>Retirar</Button> :
                    <label className="flex shrink-0 items-center gap-2"><AdminCheckbox aria-label={`Publicar ${getListingTypeLabel(row.listing.listingType)}`}
                      checked={selected.has(row.listing.id)} disabled={busy || !row.eligible}
                      onChange={event => setSelected(current => { const next = new Set(current); if (event.target.checked) next.add(row.listing.id); else next.delete(row.listing.id); return next; })} />Publicar</label>}
                </div>
              </div>;
            })}</div>
            {outcomes.length > 0 && <div role="status" className="rounded-lg border border-border p-3 text-sm">
              <p className="font-medium">Resultado por operación</p>
              <ul className="mt-1 space-y-1">{outcomes.map(outcome => <li key={outcome.listingId}>
                {rows.find(row => row.listing.id === outcome.listingId)?.listing.listingType
                  ? getListingTypeLabel(rows.find(row => row.listing.id === outcome.listingId)!.listing.listingType) : "Comercialización"}: {outcome.message}
              </li>)}</ul>
            </div>}
            {needsReload && <p role="alert" className="text-sm text-amber-800">El resultado no está confirmado. Comprobá el estado antes de volver a intentar.</p>}
          </>}
        </div>}
      </ModalContent>
      <ModalFooter>
        {withdrawTarget ? <>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setWithdrawTarget(null)}>Cancelar</Button>
          <Button type="button" disabled={busy || needsReload} loading={busy} onClick={() => void apply(
            (withdrawTarget === "all" ? enabled.map(row => row.listing.id) : [withdrawTarget]).map(listingId => ({ listingId, enabled: false })))}>
            Confirmar retirada
          </Button>
        </> : <>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cerrar</Button>
          {needsReload && <Button type="button" variant="secondary" disabled={busy} onClick={() => void checkActualState()}>Comprobar estado</Button>}
          {enabled.length > 0 && <Button type="button" variant="secondary" disabled={busy || needsReload} onClick={() => setWithdrawTarget("all")}>Retirar toda la propiedad</Button>}
          {facts && <Button type="button" disabled={busy || needsReload || selectedIds.length === 0} loading={busy}
            onClick={() => void apply(selectedIds.map(listingId => ({ listingId, enabled: true })))}>Publicar seleccionadas</Button>}
        </>}
      </ModalFooter>
    </Modal>
  </PublicationContext.Provider>;
}

export function PropertyPublicationAction({ propertyId, canEdit, published = false }: { propertyId?: string; canEdit: boolean; published?: boolean }) {
  const context = useContext(PublicationContext);
  if (!context) throw new Error("Property publication provider is missing");
  if (!canEdit) return null;
  return <Button type="button" disabled={context.busy || context.formBusy} loading={context.busy || context.formBusy}
    onClick={() => void context.open(propertyId)}>{context.visible ?? published ? "Gestionar publicación" : "Publicar en web"}</Button>;
}
