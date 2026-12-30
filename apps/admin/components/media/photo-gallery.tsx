"use client";
import { AdminCheckbox } from "@/components/shared/admin-checkbox";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { SystemIcon } from "@repo/icons";
import { Tooltip } from "@repo/ui/tooltip";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { ConfirmModal, Modal, ModalContent, ModalHeader, ModalTitle } from "@repo/ui/modal";
import { useToast } from "@repo/ui/toast";
import { buildReorderItems, sortImagesByOrder } from "@/lib/property/image-upload";
import { useImagePreviewUrl } from "@/lib/property/image-preview-url";

export type GalleryImage = {
  id: string; url: string | null; altText: string | null; storageKey: string;
  isCover: boolean; sortOrder: number; createdAt: string;
};
type Result = { ok: true } | { ok: false; error: string };
type Props<T extends GalleryImage> = {
  images: T[];
  onEdit: (image: T) => void;
  reorder: (items: { id: string; sortOrder: number }[]) => Promise<{ ok: true; images: T[] } | { ok: false; error: string }>;
  remove: (ids: string[]) => Promise<Result>;
  managementBlocked?: boolean;
  canManage?: boolean;
};

const preferenceKey = "valorar:photo-gallery-view";
type View = "gallery" | "list";

function Preview({ image, className }: { image: GalleryImage; className: string }) {
  const url = useImagePreviewUrl(image.url);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={image.altText ?? "Fotografía"} className={className} />
  ) : <div className={`${className} flex items-center justify-center bg-zinc-100 text-xs text-muted`}>Sin vista previa</div>;
}

export function PhotoGallery<T extends GalleryImage>({ images, onEdit, reorder, remove, managementBlocked = false, canManage = true }: Props<T>) {
  const router = useRouter();
  const { toast } = useToast();
  const [ordered, setOrdered] = useState(() => sortImagesByOrder(images));
  const [view, setView] = useState<View>("gallery");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const draggedRef = useRef<string | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [warningDismissed, setWarningDismissed] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  const [enlarged, setEnlarged] = useState<T | null>(null);
  useEffect(() => {
    if (!busyRef.current) setOrdered(sortImagesByOrder(images));
  }, [images]);
  useEffect(() => {
    try { if (window.localStorage.getItem(preferenceKey) === "list") setView("list"); } catch { /* in-memory preference */ }
  }, []);

  const setPreference = (next: View) => {
    setView(next);
    try { window.localStorage.setItem(preferenceKey, next); } catch { /* in-memory preference */ }
  };
  const move = async (from: number, to: number) => {
    if (busyRef.current || managementBlocked || !canManage || from < 0 || to < 0 || from >= ordered.length || to >= ordered.length || from === to) return;
    const next = [...ordered];
    const [photo] = next.splice(from, 1);
    if (!photo) return;
    next.splice(to, 0, photo);
    busyRef.current = true;
    setBusy(true);
    setWarningDismissed(false);
    setSaveStatus("Guardando orden…");
    setOrdered(next.map((image, index) => ({ ...image, sortOrder: index, isCover: index === 0 }) as T));
    try {
      const result = await reorder(buildReorderItems(next));
      if (!result.ok) {
        setOrdered(sortImagesByOrder(images));
        setSaveStatus("No se guardó el orden.");
        toast.error(result.error);
        router.refresh();
        return;
      }
      // The API returns the committed order and cover in the same transaction.
      setOrdered(sortImagesByOrder(result.images));
      setSaveStatus("Orden y portada guardados.");
    } catch {
      setOrdered(sortImagesByOrder(images));
      setSaveStatus("No se guardó el orden.");
      toast.error("No se pudo actualizar la galería.");
      router.refresh();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const endDrag = () => {
    draggedRef.current = null;
    setDragged(null);
    setDropTarget(null);
  };
  const startDrag = (event: DragEvent<HTMLButtonElement>, id: string) => {
    draggedRef.current = id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
    setDragged(id);
  };
  const drop = (event: DragEvent<HTMLDivElement>, id: string) => {
    event.preventDefault();
    const from = ordered.findIndex((item) => item.id === (draggedRef.current || event.dataTransfer.getData("text/plain")));
    const to = ordered.findIndex((item) => item.id === id);
    endDrag();
    void move(from, to);
  };
  const confirmDelete = async () => {
    if (busyRef.current || managementBlocked || !canManage || !deleteIds.length) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await remove(deleteIds);
      if (!result.ok) { toast.error(result.error); return; }
      setOrdered((current) => current.filter((image) => !deleteIds.includes(image.id))
        .map((image, index) => ({ ...image, isCover: index === 0, sortOrder: index }) as T));
      setSelected([]);
      setDeleteIds([]);
      toast.success("Fotografías eliminadas.");
      router.refresh();
    } catch { toast.error("No se pudieron eliminar las fotografías."); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const coverMismatch = ordered.some((image, index) => image.isCover !== (index === 0));

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-sm text-muted">
        <p>Arrastrá desde el manipulador o usá los controles de cada fotografía.</p>
        <p role="status" className="min-h-5 text-xs" aria-live="polite">{saveStatus || "\u00a0"}</p>
      </div>
      <div className="flex gap-1 rounded-lg border border-border p-1" role="group" aria-label="Vista de fotografías">
        <Button type="button" size="sm" variant={view === "gallery" ? "secondary" : "ghost"} aria-pressed={view === "gallery"} onClick={() => setPreference("gallery")}>
          <SystemIcon name="image" className="size-4" /> Galería
        </Button>
        <Button type="button" size="sm" variant={view === "list" ? "secondary" : "ghost"} aria-pressed={view === "list"} onClick={() => setPreference("list")}>
          <SystemIcon name="list" className="size-4" /> Lista
        </Button>
      </div>
    </div>
    {managementBlocked && canManage && <p role="status" className="text-sm text-amber-800">Hay fotografías pendientes de registro. Podrás ordenar, cambiar la portada y eliminar cuando termine la carga.</p>}
    {coverMismatch && !busy && !warningDismissed && <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <p>La portada registrada no coincide con la primera posición o hay más de una portada. Al ordenar se sincronizarán orden y portada.</p>
       <Tooltip content="Cerrar advertencia de portada"><Button type="button" size="sm" variant="ghost" aria-label="Cerrar advertencia de portada" onClick={() => setWarningDismissed(true)} className="shrink-0"><SystemIcon name="close" className="size-4" /></Button></Tooltip>
    </div>}
    {canManage && selected.length > 0 && <div className="flex items-center gap-3 text-sm">
      <span>{selected.length} seleccionadas</span>
       <Button type="button" size="sm" variant="secondary" disabled={busy || managementBlocked} onClick={() => setDeleteIds(selected)}>Eliminar seleccionadas</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setSelected([])}>Deseleccionar</Button>
    </div>}
    <div className={view === "gallery" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "space-y-2"}>
      {ordered.map((image, index) => <div key={image.id}
        onDragOver={(event) => { if (!draggedRef.current || busyRef.current) return; event.preventDefault(); event.dataTransfer.dropEffect = "move"; if (dropTarget !== image.id) setDropTarget(image.id); }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropTarget(null); }}
        onDrop={(event) => drop(event, image.id)}
        data-drop-target={dropTarget === image.id && dragged !== image.id}
        data-cover={image.isCover}
        className={`${view === "gallery" ? "overflow-hidden rounded-xl" : "flex flex-wrap items-center gap-3 rounded-lg p-2"} border ${image.isCover ? "border-brand-green/40 bg-brand-green/5 dark:border-emerald-400/40 dark:bg-emerald-400/10" : "border-border bg-surface"} ${dropTarget === image.id && dragged !== image.id ? "ring-2 ring-brand-green/60 ring-inset dark:ring-emerald-400/60" : ""} ${dragged === image.id ? "opacity-50" : ""}`}>
         <Tooltip content={`Ampliar fotografía ${index + 1}`}><button type="button" className={view === "gallery" ? "block aspect-video w-full overflow-hidden bg-zinc-100" : "size-16 shrink-0 overflow-hidden rounded"}
          aria-label={`Ampliar fotografía ${index + 1}`} onClick={() => setEnlarged(image)}>
          <Preview image={image} className="size-full object-cover pointer-events-none" />
         </button></Tooltip>
        <div className={view === "gallery" ? "space-y-2 p-3" : "min-w-0 flex-1 space-y-1"}>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{index + 1} de {ordered.length}</span>
            <Badge variant="info" className={image.isCover ? "" : "invisible"} aria-hidden={!image.isCover}>Portada</Badge>
            {view === "list" && <span className="truncate text-muted">{image.altText ? `Descripción: ${image.altText}` : "Nombre de archivo no disponible"}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-1">
              {canManage && <><Tooltip content={`Arrastrar fotografía ${index + 1} para reordenar`}><button type="button" draggable={!busy && !managementBlocked} aria-label={`Arrastrar fotografía ${index + 1} para reordenar`}
               disabled={busy || managementBlocked} onDragStart={(event) => startDrag(event, image.id)} onDragEnd={endDrag}
              className="inline-flex size-8 shrink-0 cursor-grab items-center justify-center rounded text-muted hover:text-foreground active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-primary">
              <SystemIcon name="grip" className="size-4" />
             </button></Tooltip>
            <label className="mr-1 flex items-center gap-1 text-xs">
               <AdminCheckbox checked={selected.includes(image.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, image.id] : current.filter((id) => id !== image.id))} aria-label={`Seleccionar fotografía ${index + 1}`} /> Seleccionar
            </label>
              <Tooltip content={`Subir fotografía ${index + 1}`}><Button type="button" size="sm" variant="ghost" disabled={busy || managementBlocked || index === 0} aria-label={`Subir fotografía ${index + 1}`} onClick={() => void move(index, index - 1)}><SystemIcon name="sortAsc" className="size-4" /></Button></Tooltip>
              <Tooltip content={`Bajar fotografía ${index + 1}`}><Button type="button" size="sm" variant="ghost" disabled={busy || managementBlocked || index === ordered.length - 1} aria-label={`Bajar fotografía ${index + 1}`} onClick={() => void move(index, index + 1)}><SystemIcon name="sortDesc" className="size-4" /></Button></Tooltip>
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onEdit(image)}>Editar</Button>
             <Button type="button" size="sm" variant="secondary" disabled={busy || managementBlocked || index === 0} aria-hidden={index === 0}
              className={index === 0 ? "invisible" : ""} onClick={() => void move(index, 0)}>Usar como portada</Button>
             <Button type="button" size="sm" variant="secondary" disabled={busy || managementBlocked} onClick={() => setDeleteIds([image.id])}>Eliminar</Button></>}
          </div>
        </div>
      </div>)}
    </div>
    <ConfirmModal open={deleteIds.length > 0} onClose={() => setDeleteIds([])} onConfirm={() => void confirmDelete()}
      title="Eliminar fotografías" description={`¿Eliminar ${deleteIds.length} fotografía${deleteIds.length === 1 ? "" : "s"}? La siguiente por orden será la portada.`}
      confirmLabel="Eliminar" loading={busy} />
    <Modal open={enlarged !== null} onClose={() => setEnlarged(null)} size="xl">
      <ModalHeader><ModalTitle>Fotografía ampliada</ModalTitle></ModalHeader>
      <ModalContent>{enlarged && <Preview image={enlarged} className="max-h-[70vh] w-full object-contain" />}</ModalContent>
    </Modal>
  </div>;
}
