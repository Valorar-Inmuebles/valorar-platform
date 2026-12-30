"use client";

import { SystemIcon } from "@repo/icons";

import { useRouter } from "next/navigation";

import { useState, useTransition } from "react";

import { Button } from "@repo/ui/button";
import { AdminIconLink } from "@/components/shared/admin-icon-link";
import { AdminIconButton } from "@/components/shared/admin-icon-button";
import { DropdownMenu } from "@repo/ui/dropdown-menu";
import { ConfirmModal } from "@repo/ui/modal";

import { useToast } from "@repo/ui/toast";

import { PropertyArchiveModalContent } from "@/components/property/property-archive-modal-content";
import { PropertyDeletionPanel } from "@/components/property/property-deletion-panel";

import {
  archivePropertyAction,
  restorePropertyAction,
} from "@/lib/api/property-actions";

import type { AdminProperty } from "@/lib/api/types/property";
import type { PropertyListItem } from "@repo/shared-types";

type LifecycleProperty = Pick<AdminProperty, "id" | "title" | "isActive"> & Pick<Partial<AdminProperty>, "internalCode">;

type PropertyRowActionsProps = {
  property: LifecycleProperty;

  publicUrl: string | null;

  activeListingsCount?: number;
  capabilities?: PropertyListItem["capabilities"];
};

type PropertyLifecycleActionsProps = {
  property: LifecycleProperty;
  activeListingsCount?: number;
  presentation?: "buttons" | "menu";
  capabilities?: PropertyListItem["capabilities"];
  canManageDeletion?: boolean;
};

export function PropertyLifecycleActions({
  property,
  activeListingsCount = 0,
  presentation = "buttons",
  capabilities,
  canManageDeletion = false,
}: PropertyLifecycleActionsProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showDeletionReview, setShowDeletionReview] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleArchive = () => {
    startTransition(async () => {
      const result = await archivePropertyAction(property.id);
      setShowArchiveModal(false);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success("Propiedad archivada correctamente.");
      router.refresh();
    });
  };

  const handleRestore = () => {
    startTransition(async () => {
      const result = await restorePropertyAction(property.id);
      setShowRestoreModal(false);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success("Propiedad restaurada correctamente.");
      router.refresh();
    });
  };

  const allowed = property.isActive
    ? (capabilities?.canArchive ?? true)
    : (capabilities?.canRestore ?? true);
  if (!allowed && !(canManageDeletion && !property.isActive)) return null;

  const lifecycleAction = property.isActive
    ? {
        id: "archive",
        label: "Archivar propiedad",
        destructive: true,
        onSelect: () => setShowArchiveModal(true),
      }
    : {
        id: "restore",
        label: "Restaurar propiedad",
        onSelect: () => setShowRestoreModal(true),
      };

  return (
    <>
      {presentation === "menu" ? (
        <DropdownMenu
          ariaLabel="Más acciones de la propiedad"
          asChild
          align="end"
          disabled={isPending}
          trigger={
            <AdminIconButton
              label="Más acciones de la propiedad"
              icon={<svg viewBox="0 0 24 24" fill="currentColor" className="size-4" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>}
            />
          }
          items={[
            ...(allowed ? [lifecycleAction] : []),
            ...(canManageDeletion && !property.isActive ? [{ id: "deletion-review", label: "Eliminación definitiva", destructive: true, onSelect: () => setShowDeletionReview(true) }] : []),
          ]}
        />
      ) : property.isActive ? (
        <Button
          variant="outline-secondary"
          size="sm"
          disabled={isPending}
          onClick={() => setShowArchiveModal(true)}
        >
          Archivar
        </Button>
      ) : (
        <Button
          variant="outline-secondary"
          size="sm"
          disabled={isPending}
          onClick={() => setShowRestoreModal(true)}
        >
          Restaurar
        </Button>
      )}

      <ConfirmModal
        open={showArchiveModal}
        onClose={() => setShowArchiveModal(false)}
        onConfirm={handleArchive}
        title="Archivar propiedad"
        description={
          <PropertyArchiveModalContent
            propertyTitle={property.title}
            activeListingsCount={activeListingsCount}
          />
        }
        confirmLabel="Archivar"
        cancelLabel="Cancelar"
        loading={isPending}
      />

      {showDeletionReview && canManageDeletion && !property.isActive &&
        <PropertyDeletionPanel property={property} onClose={() => setShowDeletionReview(false)} />}

      <ConfirmModal
        open={showRestoreModal}
        onClose={() => setShowRestoreModal(false)}
        onConfirm={handleRestore}
        title="Restaurar propiedad"
        description={
          <>
            ¿Restaurar <strong>{property.title}</strong>? Volverá a estar activa
            y podrá gestionarse normalmente.
          </>
        }
        confirmLabel="Restaurar"
        cancelLabel="Cancelar"
        loading={isPending}
      />
    </>
  );
}

export function PropertyRowActions({
  property,
  publicUrl,
  activeListingsCount = 0,
  capabilities,
}: PropertyRowActionsProps) {
  return (
    <div className="flex flex-nowrap items-center justify-end gap-2 whitespace-nowrap">
      {publicUrl ? (
        <AdminIconLink
          href={publicUrl}
          label="Ver en web"
          icon={<SystemIcon name="publication" className="size-3.5" />}
          external
        />
      ) : null}
      {(capabilities?.canEdit ?? true) ? (
        <AdminIconLink
          href={`/propiedades/${property.id}`}
          label="Editar"
          icon={<SystemIcon name="edit" className="size-3.5" />}
        />
      ) : null}
      <PropertyLifecycleActions
        property={property}
        activeListingsCount={activeListingsCount}
        capabilities={capabilities}
        presentation="menu"
      />
    </div>
  );
}
