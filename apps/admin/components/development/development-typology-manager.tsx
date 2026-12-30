"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@repo/ui/button";
import {
  SidePanel,
  SidePanelContent,
  SidePanelDescription,
  SidePanelHeader,
  SidePanelTitle,
} from "@repo/ui/side-panel";
import { DevelopmentEmptyState } from "@/components/development/development-empty-state";
import { DevelopmentTypologyForm } from "@/components/development/development-typology-form";
import { DevelopmentTypologyTable } from "@/components/development/development-typology-table";
import { listDevelopmentTypologyFeatureAssignmentsAction } from "@/lib/api/development-typology-feature-actions";
import type { AdminDevelopmentTypology } from "@/lib/api/types/development-typology";
import type { AdminDevelopmentTypologyFeatureAssignment } from "@/lib/api/types/development-typology-feature";
import type { AdminPropertyFeature } from "@/lib/api/types/property-feature";
import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";

type PanelMode = "create" | "edit" | null;

type DevelopmentTypologyManagerProps = {
  developmentId: string;
  typologies: AdminDevelopmentTypology[];
  featureCatalog: AdminPropertyFeature[];
  groups: CatalogItem[]; features: CatalogItem[]; sets: CatalogItem[];
};

export function DevelopmentTypologyManager({
  developmentId,
  typologies,
  featureCatalog,
  groups, features, sets,
}: DevelopmentTypologyManagerProps) {
  const router = useRouter();
  const [panelMode, setPanelMode] = useState<PanelMode>(null);
  const [editingTypology, setEditingTypology] =
    useState<AdminDevelopmentTypology | null>(null);
  const [featureAssignments, setFeatureAssignments] = useState<
    AdminDevelopmentTypologyFeatureAssignment[]
  >([]);
  const [loadingFeatures, setLoadingFeatures] = useState(false);
  const [featureError, setFeatureError] = useState(false);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const closePanel = () => {
    setPanelMode(null);
    setEditingTypology(null);
    setFeatureAssignments([]);
    setFeatureError(false);
  };

  const openCreate = () => {
    setEditingTypology(null);
    setFeatureAssignments([]);
    setFeatureError(false);
    setPanelMode("create");
  };

  const openEdit = (typology: AdminDevelopmentTypology) => {
    setFeatureError(false);
    setFeatureAssignments([]);
    setEditingTypology(typology);
    setPanelMode("edit");
  };

  useEffect(() => {
    if (panelMode !== "edit" || !editingTypology) {
      return;
    }

    let cancelled = false;
    setLoadingFeatures(true);

    listDevelopmentTypologyFeatureAssignmentsAction(editingTypology.id)
      .then((assignments) => {
        if (!cancelled) {
          setFeatureAssignments(assignments);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFeatureError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingFeatures(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [panelMode, editingTypology]);

  const handleFormSuccess = () => {
    closePanel();
    router.refresh();
  };

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={openCreate}>Nueva tipología</Button>
      </div>

      {typologies.length === 0 ? (
        <DevelopmentEmptyState
          title="Sin tipologías"
          description="Agregá modelos de unidades para describir las variantes del emprendimiento."
          action={<Button onClick={openCreate}>Nueva tipología</Button>}
        />
      ) : (
        <DevelopmentTypologyTable
          developmentId={developmentId}
          typologies={typologies}
          onEdit={openEdit}
          pendingActionId={pendingActionId}
          setPendingActionId={setPendingActionId}
          isPending={isPending}
          startTransition={startTransition}
        />
      )}

      <SidePanel open={panelMode != null} onClose={closePanel} width="lg">
        <SidePanelHeader>
          <SidePanelTitle>
            {panelMode === "create" ? "Nueva tipología" : "Editar tipología"}
          </SidePanelTitle>
          <SidePanelDescription>
            {panelMode === "create"
              ? "Solo el nombre y la descripción son obligatorios. Podés completar el resto más adelante."
              : "Modificá los datos y las características de la tipología."}
          </SidePanelDescription>
        </SidePanelHeader>

        <SidePanelContent>
          {featureError ? <p role="alert" className="text-sm text-red-700">No se pudieron cargar las características de esta tipología. Cerrá el panel y volvé a abrirlo para reintentar.</p> : null}
          {loadingFeatures ? <p role="status" className="text-sm text-muted">Cargando características…</p> : null}
          {panelMode && !loadingFeatures && !featureError ? (
            <DevelopmentTypologyForm
              developmentId={developmentId}
              mode={panelMode}
              typology={editingTypology ?? undefined}
              sortOrder={typologies.length}
              featureCatalog={featureCatalog}
              groups={groups}
              features={features}
              sets={sets}
              featureAssignments={featureAssignments}
              onSuccess={handleFormSuccess}
              onCancel={closePanel}
            />
          ) : null}
        </SidePanelContent>
      </SidePanel>
    </>
  );
}
