"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Button } from "@repo/ui/button";
import { HelperText } from "@repo/ui/form-field";
import { validateImageFile } from "@/lib/property/image-upload";
import { uploadImageWithProgress, type TransferResult } from "@/lib/property/image-transfer";

type Status = "pending" | "uploading" | "processing" | "done" | "error" | "cancelled";
type Task = {
  id: string;
  file: File;
  preview: string;
  status: Status;
  loaded: number;
  total: number | null;
  error?: string;
  controller: AbortController;
  previous: Promise<void>;
  finish: () => void;
  sortOrder: number;
  registrationAttempted: boolean;
  signed?: TransferResult;
  transferred?: boolean;
};

type Props = {
  disabled?: boolean;
  initialCount: number;
  initialSortOrder: number;
  requestUploadUrl: (file: File) => Promise<TransferResult>;
  register: (file: File, signed: TransferResult, sortOrder: number) => Promise<void>;
  onRegistered: () => void;
  onBusyChange?: (busy: boolean) => void;
};

const CONCURRENCY = 3;
const LIMIT = 30;
const statusLabel: Record<Status, string> = {
  pending: "Pendiente", uploading: "Subiendo", processing: "Procesando",
  done: "Completada", error: "Error", cancelled: "Cancelada",
};

export function PhotoUploadQueue({ disabled = false, initialCount, initialSortOrder, requestUploadUrl, register, onRegistered, onBusyChange }: Props) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef<Task[]>([]);
  const active = useRef(0);
  const baseCount = useRef(initialCount);
  const nextOrder = useRef(initialSortOrder + 1);
  const tail = useRef(Promise.resolve());
  const mounted = useRef(true);
  const actions = useRef({ requestUploadUrl, register, onRegistered });
  actions.current = { requestUploadUrl, register, onRegistered };

  const publish = useCallback(() => {
    if (mounted.current) setTasks([...queue.current]);
  }, []);
  const update = useCallback((task: Task, patch: Partial<Pick<Task, "status" | "loaded" | "total" | "error">>) => {
    Object.assign(task, patch);
    publish();
  }, [publish]);

  const pump = useCallback(() => {
    while (active.current < CONCURRENCY) {
      const task = queue.current.find((item) => item.status === "pending");
      if (!task) return;
      active.current += 1;
      update(task, { status: "uploading", loaded: 0, total: null, error: undefined });
      void (async () => {
        try {
          const signed = task.signed ?? await actions.current.requestUploadUrl(task.file);
          task.signed = signed;
          if (task.controller.signal.aborted) throw new DOMException("Carga cancelada", "AbortError");
          if (!task.transferred) {
            await uploadImageWithProgress(signed, task.file, task.controller.signal, (loaded, total) => {
              update(task, { loaded, total });
            });
            task.transferred = true;
          }
          update(task, { status: "processing", loaded: task.file.size, total: task.file.size });
          await task.previous;
          if (task.controller.signal.aborted) throw new DOMException("Carga cancelada", "AbortError");
          // Metadata writes are serialized in selection order. A retry reuses the same key.
          task.registrationAttempted = true;
          await actions.current.register(task.file, signed, task.sortOrder);
          update(task, { status: "done" });
          actions.current.onRegistered();
        } catch (cause) {
          update(task, {
            status: task.controller.signal.aborted ? "cancelled" : "error",
            error: task.controller.signal.aborted ? undefined : cause instanceof Error ? cause.message : "No se pudo cargar la fotografía.",
          });
        } finally {
          task.finish();
          active.current -= 1;
          pump();
        }
      })();
    }
  }, [update]);

  useEffect(() => {
    mounted.current = true;
    const queued = queue.current;
    return () => {
      mounted.current = false;
      for (const task of queued) {
        if (task.status === "uploading") task.controller.abort();
        URL.revokeObjectURL(task.preview);
      }
    };
  }, []);

  const inFlight = tasks.some((item) => item.status === "pending" || item.status === "uploading" || item.status === "processing");
  useEffect(() => { onBusyChange?.(inFlight); }, [inFlight, onBusyChange]);
  useEffect(() => {
    if (!inFlight) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const beforeLink = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a[href]");
      if (link && link.getAttribute("href") !== window.location.pathname && !window.confirm("Hay fotografías en carga. ¿Querés salir y cancelar las transferencias?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", beforeLink, true);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", beforeLink, true); };
  }, [inFlight]);

  const add = (files: FileList | File[]) => {
    setError("");
    if (disabled) return;
    for (const file of Array.from(files)) {
      const invalid = validateImageFile(file);
      if (invalid) { setError(`${file.name}: ${invalid}`); continue; }
      const reserved = queue.current.filter((task) => !["error", "cancelled"].includes(task.status)).length;
      if (baseCount.current + reserved >= LIMIT) { setError(`Se permiten como máximo ${LIMIT} fotografías.`); break; }
      let finish = () => {};
      const done = new Promise<void>((resolve) => { finish = resolve; });
      const task: Task = {
        id: crypto.randomUUID(), file, preview: URL.createObjectURL(file), status: "pending", loaded: 0, total: null,
        controller: new AbortController(), previous: tail.current, finish, sortOrder: nextOrder.current++, registrationAttempted: false,
      };
      tail.current = done;
      queue.current.push(task);
    }
    publish();
    pump();
  };
  const cancel = (task: Task) => {
    if (task.status === "pending") { task.controller.abort(); update(task, { status: "cancelled" }); task.finish(); }
    else if (task.status === "uploading") task.controller.abort();
  };
  const retry = (task: Task) => {
    if (task.status !== "error") return;
    const reserved = queue.current.filter((item) => !["error", "cancelled"].includes(item.status)).length;
    if (!task.transferred && baseCount.current + reserved >= LIMIT) { setError(`Se permiten como máximo ${LIMIT} fotografías.`); return; }
    task.controller = new AbortController();
    task.previous = tail.current;
    const done = new Promise<void>((resolve) => { task.finish = resolve; });
    tail.current = done;
    update(task, { status: "pending", loaded: 0, total: null, error: undefined });
    pump();
  };

  const uploaded = tasks.filter((item) => item.status === "done").length;
  const totalBytes = tasks.filter((item) => item.status !== "cancelled").reduce((sum, item) => sum + item.file.size, 0);
  const transferred = tasks.filter((item) => item.status !== "cancelled").reduce((sum, item) => sum + Math.min(item.loaded, item.file.size), 0);
  return (
    <div className="space-y-4">
      <div className={`rounded-xl border-2 border-dashed px-6 py-8 text-center ${dragging ? "border-emerald-500 bg-emerald-50" : "border-border bg-slate-50"}`}
        onDragOver={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); if (!disabled) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); add(event.dataTransfer.files); }}>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple className="sr-only"
          disabled={disabled} aria-label="Seleccionar fotografías" onChange={(event: ChangeEvent<HTMLInputElement>) => { if (event.target.files) add(event.target.files); event.target.value = ""; }} />
        <p className="text-sm font-medium">Arrastrá fotografías aquí o seleccioná archivos</p>
        <p className="mt-1 text-sm text-muted">JPG, PNG, WebP o GIF · hasta 10 MB por archivo · máximo 30 fotografías</p>
        <Button type="button" variant="secondary" className="mt-3" disabled={disabled} onClick={() => input.current?.click()}>
          Seleccionar fotografías
        </Button>
      </div>
      {error && <HelperText className="text-red-600">{error}</HelperText>}
      {tasks.length > 0 && <div aria-live="polite" className="space-y-3">
        <p className="text-sm text-muted">{uploaded} de {tasks.length} fotografías registradas · {totalBytes ? Math.floor(100 * transferred / totalBytes) : 0}% de bytes transferidos</p>
        {tasks.map((task) => <div key={task.id} className="flex items-center gap-3 rounded-lg border border-border bg-white p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={task.preview} alt="" className="size-14 shrink-0 rounded object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{task.file.name}</p>
            <p className="text-xs text-muted">{statusLabel[task.status]}{task.status === "uploading" && task.total ? ` · ${Math.floor(100 * task.loaded / task.total)}%` : ""}</p>
            {task.status === "uploading" && task.total ? <progress aria-label={`Progreso de ${task.file.name}`} value={task.loaded} max={task.total} className="h-1.5 w-full accent-emerald-600" /> : null}
            {task.error && <p role="alert" className="text-xs text-red-600">{task.error}</p>}
          </div>
          {task.status === "error" && <Button type="button" size="sm" variant="secondary" onClick={() => retry(task)}>Reintentar</Button>}
          {(task.status === "pending" || task.status === "uploading") && <Button type="button" size="sm" variant="secondary" onClick={() => cancel(task)}>Cancelar</Button>}
        </div>)}
      </div>}
      <HelperText>La carga se completa al registrar cada fotografía en la galería. Podés agregar más mientras se suben las anteriores.</HelperText>
    </div>
  );
}
