"use client";

import { useEffect, useRef, useState } from "react";
import type { PropertyDeletionConfiguration } from "@repo/shared-types";
import { Card } from "@repo/ui/card";
import { Button } from "@repo/ui/button";
import { ConfirmModal } from "@repo/ui/modal";
import { useToast } from "@repo/ui/toast";
import {
  readDeletionConfiguration,
  updateDeletionConfiguration,
} from "@/lib/api/property-deletion-actions";

export function TenantDeletionConfiguration({
  tenantId,
}: {
  tenantId: string;
}) {
  const [config, setConfig] = useState<PropertyDeletionConfiguration | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const lock = useRef(false);
  const { toast } = useToast();
  useEffect(() => {
    let live = true;
    void readDeletionConfiguration(tenantId)
      .then((r) => {
        if (live) {
          if (r.ok) setConfig(r.data);
          else setError(r.message);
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
  }, [tenantId]);
  async function refresh() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const r = await readDeletionConfiguration(tenantId);
      setConfig(r.ok ? r.data : null);
      setError(r.ok ? null : r.message);
    } catch {
      setConfig(null);
      setError("No se pudo conectar con el servidor.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save() {
    if (!config || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const r = await updateDeletionConfiguration(tenantId, {
        enabled: !config.enabled,
        expectedVersion: config.version,
      });
      setConfirm(false);
      if (r.ok) {
        setConfig(r.data);
        setError(null);
        toast.success("Permiso de eliminación definitiva actualizado.");
      } else {
        setError(r.message);
        setConfig(null);
        toast.error(r.message);
      }
    } catch {
      setConfirm(false);
      setConfig(null);
      setError(
        "No se pudo confirmar el cambio. Actualizá el estado antes de reintentar.",
      );
      toast.error("No se pudo confirmar el cambio.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Card id="eliminacion-definitiva" className="scroll-mt-6 space-y-4 p-5">
      <h2 className="text-base font-semibold">
        Permitir eliminación definitiva de propiedades
      </h2>
      <p className="text-sm text-muted">
        Sólo Superusuario puede cambiar esta autorización. Por defecto está
        deshabilitada. La ejecución continúa bloqueada hasta completar la
        acreditación técnica.
      </p>
      <p role="status" className="text-sm">
        {config
          ? `${config.enabled ? "Habilitada" : "Deshabilitada"} · Versión ${config.version}`
          : error
            ? "Estado no disponible"
            : "Cargando configuración…"}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={!config || busy}
          onClick={() => setConfirm(true)}
        >
          {config?.enabled ? "Deshabilitar" : "Habilitar"}
        </Button>
        <Button
          variant="outline-secondary"
          disabled={busy}
          onClick={() => void refresh()}
        >
          Actualizar estado
        </Button>
      </div>
      <ConfirmModal
        open={confirm}
        onClose={() => {
          if (!lock.current) setConfirm(false);
        }}
        onConfirm={() => void save()}
        title={
          config?.enabled
            ? "Deshabilitar eliminación definitiva"
            : "Habilitar eliminación definitiva"
        }
        description="Este cambio afecta únicamente al tenant indicado y a sus administradores. No habilita la ejecución técnica de purgas."
        loading={busy}
        confirmDisabled={!config}
      />
    </Card>
  );
}
