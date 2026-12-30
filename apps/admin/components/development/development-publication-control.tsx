"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Modal, ModalHeader, ModalTitle, ModalContent, ModalFooter } from "@repo/ui/modal";
import { ErrorMessage } from "@repo/ui/form-field";
import { decideDevelopmentPublicationAction, readDevelopmentPublicationAction } from "@/lib/api/development-actions";
import type { AdminDevelopment } from "@/lib/api/types/development";

type SaveDraft = () => Promise<string | null>;
const SaveContext = createContext<{ register: (save: SaveDraft) => () => void; save: () => Promise<string | null> } | null>(null);

export function DevelopmentPublicationProvider({ children }: { children: ReactNode }) {
  const saveRef = useRef<SaveDraft | null>(null);
  const register = useCallback((save: SaveDraft) => {
    saveRef.current = save;
    return () => { if (saveRef.current === save) saveRef.current = null; };
  }, []);
  const save = useCallback(() => saveRef.current?.() ?? Promise.resolve(null), []);
  return <SaveContext.Provider value={{ register, save }}>{children}</SaveContext.Provider>;
}

export function DevelopmentPublicationSaveRegistration({ onSave }: { onSave: SaveDraft }) {
  const register = useContext(SaveContext)?.register;
  const callback = useRef(onSave);
  callback.current = onSave;
  useEffect(() => register?.(() => callback.current()), [register]);
  return null;
}

export function DevelopmentPublicationControl({ development, hasCoverImage, canEdit }: {
  development: AdminDevelopment; hasCoverImage: boolean; canEdit: boolean;
}) {
  const router = useRouter();
  const saveDraft = useContext(SaveContext)?.save;
  const reviewOnMount = useRef(false);
  const [review, setReview] = useState({ development, hasCoverImage });
  const [enabled, setEnabled] = useState(Boolean(development.publicationEnabled));
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [checking, setChecking] = useState(false);
  const eligible = review.development.isActive && review.hasCoverImage && Boolean(review.development.title.trim() && review.development.shortDescription.trim() && review.development.description.trim());
  // Keep the historical public predicate for effective visibility; new decisions require stronger validation.
  const visible = enabled && review.development.isActive && review.hasCoverImage && Boolean(review.development.title && review.development.shortDescription && review.development.description);
  const label = visible ? "Visible en web" : enabled ? "Publicación bloqueada · revisar requisitos" : "No publicada";
  useEffect(() => {
    if (reviewOnMount.current || new URLSearchParams(window.location.search).get("publication") !== "review") return;
    reviewOnMount.current = true;
    void (async () => {
      const result = await readDevelopmentPublicationAction(development.id);
      if (result.ok) { setReview(result); setEnabled(Boolean(result.development.publicationEnabled)); }
      else setError(result.error);
      setOpen(true);
    })();
  }, [development.id]);
  const openReview = async () => {
    if (checking || pending) return;
    setChecking(true); setError(null);
    try {
      if (saveDraft) {
        const id = await saveDraft();
        if (!id) return;
      }
      const result = await readDevelopmentPublicationAction(development.id);
      if (!result.ok) { setError(result.error); setOpen(true); return; }
      setReview(result);
      setEnabled(Boolean(result.development.publicationEnabled));
      setOpen(true);
    } finally { setChecking(false); }
  };
  const decide = () => {
    setError(null);
    startTransition(async () => {
      const result = await decideDevelopmentPublicationAction(development.id, !enabled);
      if (!result.ok) { setError(result.error); return; }
      setEnabled(!enabled);
      setOpen(false);
      router.refresh();
    });
  };

  return <>
    <Badge variant={visible ? "success" : enabled ? "warning" : "neutral"} className="admin-badge-sm">{label}</Badge>
    {canEdit && <Button type="button" size="sm" variant={enabled ? "secondary" : "primary"} loading={checking} disabled={checking || pending} onClick={() => void openReview()}>
      {enabled ? "Retirar de web" : "Publicar en web"}
    </Button>}
    <Modal open={open} onClose={() => { if (!pending) setOpen(false); }} size="sm">
      <ModalHeader><ModalTitle>{enabled ? "Retirar emprendimiento de la web" : "Publicar emprendimiento en la web"}</ModalTitle></ModalHeader>
      <ModalContent className="space-y-3 text-sm">
        <p>{enabled ? "El emprendimiento dejará de aparecer en el sitio público; conservará su información y sus imágenes." : "Esta acción hará visible el emprendimiento en el sitio público de forma explícita."}</p>
        {!enabled && !eligible && <p role="alert" className="text-amber-800">Para publicar, el proyecto debe estar activo y tener título, ambas descripciones y una imagen de portada. Revisá Datos generales e Imágenes.</p>}
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </ModalContent>
      <ModalFooter><Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>Cancelar</Button><Button loading={pending} disabled={pending || (!enabled && !eligible)} onClick={decide}>{enabled ? "Retirar" : "Publicar"}</Button></ModalFooter>
    </Modal>
  </>;
}
