"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  SidePanel,
  SidePanelContent,
  SidePanelDescription,
  SidePanelHeader,
  SidePanelTitle,
} from "@repo/ui/side-panel";
import { DevelopmentEmptyState } from "@/components/development/development-empty-state";
import { DevelopmentImageForm } from "@/components/development/development-image-form";
import { PhotoGallery } from "@/components/media/photo-gallery";
import { PhotoUploadQueue } from "@/components/media/photo-upload-queue";
import {
  createDevelopmentImageAction,
  deleteDevelopmentImagesAction,
  getDevelopmentImageUploadUrlAction,
  reorderDevelopmentImagesAction,
} from "@/lib/api/development-image-actions";
import type { AdminDevelopmentImage } from "@/lib/api/types/development-image";
import { sortImagesByOrder } from "@/lib/property/image-upload";

type DevelopmentImageManagerProps = {
  developmentId: string;
  developmentIsActive: boolean;
  images: AdminDevelopmentImage[];
};

export function DevelopmentImageManager({
  developmentId,
  developmentIsActive,
  images,
}: DevelopmentImageManagerProps) {
  const router = useRouter();
  const [editingImage, setEditingImage] = useState<AdminDevelopmentImage | null>(
    null,
  );
  const [galleryImages, setGalleryImages] = useState(images);
  const [uploading, setUploading] = useState(false);
  const awaitingImages = useRef(new Set<string>());
  const awaitingRemoval = useRef(new Set<string>());
  const awaitingOrder = useRef<string | null>(null);
  useEffect(() => {
    const serverIds = new Set(images.map(image => image.id));
    for (const id of awaitingImages.current) if (serverIds.has(id)) awaitingImages.current.delete(id);
    for (const id of awaitingRemoval.current) if (!serverIds.has(id)) awaitingRemoval.current.delete(id);
    setGalleryImages(current => {
      const merged = [...images.filter(image => !awaitingRemoval.current.has(image.id)),
        ...current.filter(image => awaitingImages.current.has(image.id) && !serverIds.has(image.id))];
      const confirmed = sortImagesByOrder(merged);
      if (awaitingOrder.current) {
        if (confirmed.map(image => image.id).join(",") === awaitingOrder.current) awaitingOrder.current = null;
        else return current;
      }
      return confirmed;
    });
  }, [images]);

  const canCreate = developmentIsActive;

  const closePanel = () => {
    setEditingImage(null);
  };

  return (
    <>
      {!developmentIsActive ? (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          El emprendimiento está archivado. Restauralo para agregar nuevas
          imágenes.
        </p>
      ) : null}

      {developmentIsActive && galleryImages.length === 0 ? (
        <p className="mb-4 rounded-lg border border-border bg-surface-alt px-4 py-3 text-sm text-muted" role="note">
          Cargar una portada no publica el emprendimiento. La publicación se decide desde el encabezado.
        </p>
      ) : null}

      {canCreate ? (
        <div className="mb-6">
          <PhotoUploadQueue
            disabled={!canCreate}
             initialCount={galleryImages.length}
             initialSortOrder={Math.max(-1, ...galleryImages.map((image) => image.sortOrder))}
             onBusyChange={setUploading}
            requestUploadUrl={async (file) => {
              const result = await getDevelopmentImageUploadUrlAction(developmentId, { mimeType: file.type, filename: file.name });
               if (!result.ok) throw new Error(result.error);
               return result.data;
            }}
            register={async (file, signed, sortOrder) => {
              const result = await createDevelopmentImageAction(developmentId, {
                storageKey: signed.storageKey, url: signed.publicUrl, mimeType: file.type, fileSize: file.size, sortOrder,
              });
               if (!result.ok) throw new Error(result.error);
               if (!result.image) throw new Error("La imagen se registró, pero falta confirmar su identificador. Reintentá el registro con la misma carga.");
               awaitingImages.current.add(result.image.id);
               setGalleryImages(current => {
                 const next = sortImagesByOrder([...current.filter(image => image.id !== result.image!.id), result.image!]);
                 if (awaitingOrder.current) awaitingOrder.current = next.map(image => image.id).join(",");
                 return next;
               });
            }}
            onRegistered={() => router.refresh()}
          />
        </div>
      ) : null}

       {galleryImages.length === 0 ? (
        <DevelopmentEmptyState
          title="Sin imágenes"
          description={
            canCreate
              ? "Subí imágenes para definir la portada y la galería del emprendimiento."
              : "Este emprendimiento archivado no tiene imágenes registradas."
          }
        />
      ) : (
        <PhotoGallery
           images={galleryImages}
           onEdit={setEditingImage}
           managementBlocked={uploading}
           canManage={developmentIsActive}
           reorder={async items => {
             const result = await reorderDevelopmentImagesAction(developmentId, items);
             if (result.ok) { awaitingOrder.current = sortImagesByOrder(result.images).map(image => image.id).join(","); setGalleryImages(result.images); }
             return result;
           }}
           remove={async ids => {
             const result = await deleteDevelopmentImagesAction(developmentId, ids);
             if (result.ok) {
               ids.forEach(id => awaitingRemoval.current.add(id));
               setGalleryImages(current => {
                 const next = current.filter(image => !ids.includes(image.id));
                 if (awaitingOrder.current) awaitingOrder.current = next.map(image => image.id).join(",");
                 return next;
               });
             }
             return result;
           }}
        />
      )}

      <SidePanel open={editingImage != null} onClose={closePanel} width="md">
        <SidePanelHeader>
          <SidePanelTitle>Editar imagen</SidePanelTitle>
          <SidePanelDescription>
            Actualizá el texto alternativo de la imagen seleccionada.
          </SidePanelDescription>
        </SidePanelHeader>

        <SidePanelContent>
          {editingImage ? (
            <DevelopmentImageForm
              developmentId={developmentId}
              image={editingImage}
              onSuccess={() => {
                closePanel();
                router.refresh();
              }}
              onCancel={closePanel}
            />
          ) : null}
        </SidePanelContent>
      </SidePanel>
    </>
  );
}
