"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SystemIcon } from "@repo/icons";
import { AdminIconButton } from "@/components/shared/admin-icon-button";
import { AdminTable, AdminTableHead, AdminTableBody, AdminTableRow, AdminTableHeader, AdminTableCell, AdminTableActions } from "@repo/ui/admin-table";
import { Card, CardContent } from "@repo/ui/card";
import { ConfirmModal } from "@repo/ui/modal";
import { useToast } from "@repo/ui/toast";
import { deleteDevelopmentTypologyAction } from "@/lib/api/development-typology-actions";
import type { AdminDevelopmentTypology } from "@/lib/api/types/development-typology";
import { formatTypologyPrice, formatTypologySurface, formatTypologyUnits } from "@/lib/development/typology-display";

type DevelopmentTypologyTableProps = {
  developmentId: string;
  typologies: AdminDevelopmentTypology[];
  onEdit: (typology: AdminDevelopmentTypology) => void;
  pendingActionId: string | null;
  setPendingActionId: (id: string | null) => void;
  isPending: boolean;
  startTransition: (callback: () => void) => void;
};

export function DevelopmentTypologyTable({
  developmentId,
  typologies,
  onEdit,
  pendingActionId,
  setPendingActionId,
  isPending,
  startTransition,
}: DevelopmentTypologyTableProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [deleteTarget, setDeleteTarget] =
    useState<AdminDevelopmentTypology | null>(null);

  const handleDelete = () => {
    if (!deleteTarget) return;

    setPendingActionId(deleteTarget.id);
    startTransition(async () => {
      const result = await deleteDevelopmentTypologyAction(
        developmentId,
        deleteTarget.id,
      );
      setPendingActionId(null);
      setDeleteTarget(null);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success("Tipología eliminada correctamente.");
      router.refresh();
    });
  };

  return (
    <>
      <Card>
        <CardContent className="p-0">
          <AdminTable variant="integrated">
              <AdminTableHead>
                <AdminTableRow>
                  <AdminTableHeader>Tipología</AdminTableHeader>
                  <AdminTableHeader>Unidades</AdminTableHeader>
                  <AdminTableHeader>Superficie</AdminTableHeader>
                  <AdminTableHeader>Precio desde</AdminTableHeader>
                  <AdminTableHeader className="text-right">Acciones</AdminTableHeader>
                </AdminTableRow>
              </AdminTableHead>
              <AdminTableBody>
                {typologies.map((typology) => {
                  const units = formatTypologyUnits(typology);
                  const surface = formatTypologySurface(typology);
                  const price = formatTypologyPrice(typology);

                  return (
                    <AdminTableRow
                      key={typology.id}
                    >
                      <AdminTableCell>
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">
                            {typology.name}
                          </p>
                          {typology.description ? (
                            <p className="mt-0.5 line-clamp-2 text-xs text-muted">
                              {typology.description}
                            </p>
                          ) : null}
                        </div>
                      </AdminTableCell>
                      <AdminTableCell className="text-muted">{units ?? "—"}</AdminTableCell>
                      <AdminTableCell className="text-muted">{surface ?? "—"}</AdminTableCell>
                      <AdminTableCell className="text-muted">{price ?? "—"}</AdminTableCell>
                      <AdminTableCell>
                        <AdminTableActions>
                          <AdminIconButton label={`Editar ${typology.name}`} icon={<SystemIcon name="edit" className="size-4" />} disabled={isPending} onClick={() => onEdit(typology)} />
                          <AdminIconButton label={`Eliminar ${typology.name}`} icon={<SystemIcon name="trash2" className="size-4" />} disabled={isPending} onClick={() => setDeleteTarget(typology)} />
                        </AdminTableActions>
                      </AdminTableCell>
                    </AdminTableRow>
                  );
                })}
              </AdminTableBody>
          </AdminTable>
        </CardContent>
      </Card>

      <ConfirmModal
        open={deleteTarget != null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Eliminar tipología"
        description={
          deleteTarget ? (
            <>
              ¿Eliminar la tipología <strong>{deleteTarget.name}</strong>? También se eliminarán sus características asociadas.
            </>
          ) : null
        }
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        loading={isPending && pendingActionId === deleteTarget?.id}
      />
    </>
  );
}
