"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  PropertyDeletionReview,
  PropertyDeletionOperationSummary,
} from "@repo/shared-types";
import { Card } from "@repo/ui/card";
import { SidePanel, SidePanelContent, SidePanelDescription, SidePanelFooter, SidePanelHeader, SidePanelTitle } from "@repo/ui/side-panel";
import { Button } from "@repo/ui/button";
import { ConfirmModal } from "@repo/ui/modal";
import { Input } from "@repo/ui/input";
import { FormField, Label } from "@repo/ui/form-field";
import {
  readDeletionReview,
  readDeletionOperation,
  requestPropertyDeletion,
  abortPropertyDeletion,
} from "@/lib/api/property-deletion-actions";
import { useToast } from "@repo/ui/toast";
import {
  canRequestDeletion,
  deletionReason,
  deletionStage,
} from "@/lib/property/deletion-presentation";

export function DeletionOperationStatus({
  operation,
}: {
  operation: PropertyDeletionOperationSummary;
}) {
  return (
    <div className="space-y-2 text-sm" role="status">
      <p className="font-semibold">{deletionStage(operation)}</p>
      {operation.errorCode === "E3_NOT_READY" && (
        <p>
          La ejecución sigue bloqueada por la acreditación técnica pendiente.
        </p>
      )}
      <p>
        {operation.state === "COMPLETED"
          ? "El proceso terminó y sus verificaciones fueron registradas."
          : operation.state === "ABORTED"
            ? "La operación fue cancelada antes de eliminar la propiedad."
            : "El proceso todavía no está completado. No se informa una eliminación exitosa."}
      </p>
      {operation.state === "FAILED" && (
        <p>
          Se requiere recuperación técnica. El reintento desde Admin todavía no
          está disponible.
        </p>
      )}
      <p className="break-all text-muted">Operación: {operation.id}</p>
    </div>
  );
}

export function PropertyDeletionPanel({
  property,
  onClose = () => {},
}: {
  property: {
    id: string;
    title: string;
    internalCode?: string | null;
    isActive: boolean;
  };
  onClose?: () => void;
}) {
  const [review, setReview] = useState<PropertyDeletionReview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const lock = useRef(false);
  const key = useRef<string | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  useEffect(() => {
    let live = true;
    void readDeletionReview(property.id)
      .then((r) => {
        if (live) {
          setReview(r.ok ? r.data : null);
          setError(r.ok ? null : r.message);
        }
      })
      .catch(() => {
        if (live) setError("No se pudo conectar con el servidor.");
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [property.id]);
  async function refresh() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setReview(null);
    try {
      const r = await readDeletionReview(property.id);
      setReview(r.ok ? r.data : null);
      setError(r.ok ? null : r.message);
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function submit() {
    if (lock.current || !canRequestDeletion(review, text)) return;
    lock.current = true;
    setBusy(true);
    try {
      key.current ??= crypto.randomUUID();
      const result = await requestPropertyDeletion(
        property.id,
        key.current,
        text,
      );
      if (result.ok) {
        setOpen(false);
        setText("");
        if (result.executionError) toast.warning(result.executionError);
        else if (result.data.state === "COMPLETED")
          toast.success("Eliminación completada y verificada.");
        else
          toast.info(
            "Solicitud registrada. Consultá su estado en el seguimiento.",
          );
        router.push(`/propiedades/eliminacion/${result.data.id}`);
      } else {
        setError(result.message);
        toast.error(result.message);
        // Preserve the key: a network failure may have committed PREPARED.
      }
    } catch {
      setError(
        "No se pudo confirmar el estado de la solicitud. Reintentá con la misma clave.",
      );
      toast.error("No se pudo confirmar el estado de la solicitud.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const details = (
    <div className="space-y-3 text-sm">
      <p className="break-words">
        <strong>{property.title}</strong>
        <br />
        Código interno: {property.internalCode ?? "Sin código"}
      </p>
      <p>
        La eliminación definitiva es irreversible. Retira la propiedad,
        publicaciones, precios, características, accesos e imágenes asociadas.
        Los archivos compartidos, externos o de demostración se conservan.
      </p>
      {review?.counts && (
        <p>
          {review.counts.listings} publicaciones · {review.counts.prices}{" "}
          precios · {review.counts.images} imágenes. Recursos propios:{" "}
          {review.counts.ownedResources}; conservados:{" "}
          {review.counts.retainedResources}.
        </p>
      )}
      <p role="status">
        {review
          ? review.eligible
            ? "Controles informativos aprobados. Podés solicitar la eliminación; su ejecución permanece bloqueada."
            : "Propiedad bloqueada para eliminación."
          : error
            ? "No se pudo evaluar la elegibilidad."
            : "Consultando elegibilidad…"}
      </p>
      {error && <p role="alert">{error}</p>}
      {!!review?.reasons.length && (
        <ul className="list-disc space-y-1 pl-5">
          {review.reasons.map((r) => (
            <li key={r}>{deletionReason(r)}</li>
          ))}
        </ul>
      )}
      {review?.executionBlock === "E3_NOT_READY" && (
        <p className="font-medium">
          El motor de eliminación todavía no está disponible: faltan adaptadores
          acreditados de storage y cachés reales. Una solicitud preparada impide
          restaurar la propiedad hasta cancelar o resolver la operación.
        </p>
      )}
    </div>
  );
  return (
    <>
      <SidePanel open onClose={() => { if (!busy && !open) onClose(); }} width="lg">
        <SidePanelHeader><SidePanelTitle>Revisión de eliminación definitiva</SidePanelTitle>
          <SidePanelDescription>Comprobá los bloqueos antes de solicitar una eliminación.</SidePanelDescription></SidePanelHeader>
        <SidePanelContent><div className="space-y-4" id="eliminacion-definitiva">{details}
          {review?.latestOperation && <>
            <DeletionOperationStatus operation={review.latestOperation} />
            <Link className="text-sm underline" href={`/propiedades/eliminacion/${review.latestOperation.id}`}>
              Ver seguimiento de la operación
            </Link>
          </>}</div></SidePanelContent>
        <SidePanelFooter>
        <Button
          variant="outline-secondary"
          disabled={busy}
          onClick={() => void refresh()}
        >
          Actualizar revisión
        </Button>
        {!property.isActive &&
          review?.capabilityEnabled &&
          (!review.latestOperation ||
            review.latestOperation.state === "ABORTED") && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setText("");
                key.current = crypto.randomUUID();
                setOpen(true);
                void refresh();
              }}
            >
              Eliminar definitivamente
            </Button>
          )}
        </SidePanelFooter>
      </SidePanel>
      <ConfirmModal
        open={open}
        onClose={() => {
          if (!lock.current) {
            setOpen(false);
            setText("");
          }
        }}
        onConfirm={() => void submit()}
        title="Eliminar definitivamente"
        confirmLabel="Solicitar eliminación"
        loading={busy}
        confirmDisabled={busy || !canRequestDeletion(review, text)}
        description={
          <div className="space-y-4">
            {details}
            <FormField>
              <Label htmlFor="deletion-confirmation">
                Escribí ELIMINAR para confirmar
              </Label>
              <Input
                id="deletion-confirmation"
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoComplete="off"
                aria-describedby="deletion-confirmation-help"
              />
              <p id="deletion-confirmation-help" className="text-sm text-muted">
                La confirmación no estará disponible mientras existan bloqueos.
              </p>
            </FormField>
          </div>
        }
      />
    </>
  );
}

export function PropertyDeletionOperationPanel({
  operationId,
}: {
  operationId: string;
}) {
  const [operation, setOperation] =
    useState<PropertyDeletionOperationSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const lock = useRef(false);
  const { toast } = useToast();
  useEffect(() => {
    let live = true;
    void readDeletionOperation(operationId)
      .then((r) => {
        if (live) {
          setOperation(r.ok ? r.data : null);
          setError(r.ok ? null : r.message);
        }
      })
      .catch(() => {
        if (live) setError("No se pudo conectar con el servidor.");
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [operationId]);
  async function refresh() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setOperation(null);
    try {
      const r = await readDeletionOperation(operationId);
      setOperation(r.ok ? r.data : null);
      setError(r.ok ? null : r.message);
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function abort() {
    if (
      !operation ||
      lock.current ||
      (operation.state !== "PREPARED" &&
        !(operation.state === "FAILED" && !operation.dbDeletedAt))
    )
      return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await abortPropertyDeletion(operationId);
      if (result.ok) {
        setOperation(result.data);
        setError(null);
        toast.success("Solicitud cancelada. La propiedad no fue eliminada.");
      } else {
        setError(result.message);
        toast.error(result.message);
      }
    } catch {
      setError("No se pudo confirmar la cancelación. Actualizá el estado.");
      toast.error("No se pudo confirmar la cancelación.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Card className="space-y-4 p-5">
      {error ? (
        <p role="alert">{error}</p>
      ) : operation ? (
        <DeletionOperationStatus operation={operation} />
      ) : (
        <p role="status">Consultando operación…</p>
      )}
      <Button
        disabled={busy}
        variant="secondary"
        onClick={() => void refresh()}
      >
        Actualizar estado
      </Button>
      {operation &&
        !operation.dbDeletedAt &&
        (operation.state === "PREPARED" || operation.state === "FAILED") && (
          <Button
            disabled={busy}
            variant="outline-secondary"
            onClick={() => void abort()}
          >
            Cancelar solicitud
          </Button>
        )}
    </Card>
  );
}
