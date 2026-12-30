"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useBodyScrollLock } from "./body-scroll-lock";
import { useModalLayer } from "./hooks/use-modal-layer";
import { Button } from "./button";
import { cn } from "./lib/cn";
import { Tooltip } from "./tooltip";

export type ModalSize = "sm" | "md" | "lg" | "xl" | "full";

const sizeMaxW: Record<ModalSize, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  full: "max-w-none",
};

const ModalCtx = createContext<{ onClose: () => void; titleId: string } | null>(
  null,
);

function useModalCtx() {
  const ctx = useContext(ModalCtx);
  if (!ctx) throw new Error("Modal sub-components must be inside <Modal>");
  return ctx;
}

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  size?: ModalSize;
  width?: string;
  height?: string;
  closeOnOverlay?: boolean;
  children: ReactNode;
};

export function Modal({
  open,
  onClose,
  size = "md",
  width,
  height,
  closeOnOverlay = true,
  children,
}: ModalProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useBodyScrollLock(mounted);
  useModalLayer({ open, mounted, panelRef, onClose });

  useEffect(() => {
    if (open) {
      if (timerRef.current) clearTimeout(timerRef.current);
      setMounted(true);
    } else {
      setVisible(false);
      timerRef.current = setTimeout(() => setMounted(false), 200);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!mounted || !open) return;
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, [mounted, open]);

  if (!mounted) return null;

  const hasCustomDims = !!(width || height);
  const isFullScreen = size === "full" && !hasCustomDims;
  const overlayPadding = isFullScreen ? "p-0" : "p-4";

  let panelSizeClass: string;
  if (isFullScreen) {
    panelSizeClass = "h-full w-full max-w-none";
  } else if (hasCustomDims) {
    panelSizeClass = `${width ? "max-w-none" : sizeMaxW[size]} ${height ? "" : "max-h-[calc(100vh-2rem)]"}`;
  } else {
    panelSizeClass = `${sizeMaxW[size]} max-h-[calc(100vh-2rem)]`;
  }

  const panelStyle: CSSProperties = {};
  if (width) panelStyle.width = width;
  if (height) panelStyle.height = height;

  const panelRounding = isFullScreen ? "rounded-none" : "rounded-xl";

  return createPortal(
    <ModalCtx.Provider value={{ onClose, titleId }}>
      <div
        className={cn(
          "fixed inset-0 z-50 flex items-center justify-center transition-opacity duration-200",
          overlayPadding,
          visible ? "opacity-100" : "opacity-0",
        )}
      >
        <div
          data-ui-overlay-backdrop=""
          aria-hidden="true"
          className="absolute inset-0 bg-zinc-900/30 backdrop-blur-[2px]"
          onClick={closeOnOverlay ? onClose : undefined}
        />

        <div
          ref={panelRef}
          data-ui-modal=""
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          style={panelStyle}
          className={cn(
            "relative z-10 flex w-full flex-col overflow-hidden border border-zinc-200 bg-white shadow-xl shadow-zinc-900/[0.12] ring-1 ring-zinc-900/[0.04] transition-[opacity,transform] duration-200",
            panelRounding,
            panelSizeClass,
            visible ? "scale-100 opacity-100" : "scale-95 opacity-0",
          )}
        >
          {children}
        </div>
      </div>
    </ModalCtx.Provider>,
    document.body,
  );
}

export function ModalHeader({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { onClose } = useModalCtx();
  return (
    <div
      className={cn(
        "flex shrink-0 items-start justify-between gap-4 border-b border-zinc-100 px-6 py-5",
        className,
      )}
    >
      <div className="flex-1">{children}</div>
      <Tooltip content="Cerrar ventana"><button
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
      >
        <XIcon />
      </button></Tooltip>
    </div>
  );
}

export function ModalTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const context = useContext(ModalCtx);
  const fallbackId = useId();
  const titleId = context?.titleId ?? fallbackId;
  return (
    <h2
      id={titleId}
      data-ui-dialog-title=""
      className={cn(
        "text-sm font-medium tracking-tight text-zinc-900",
        className,
      )}
    >
      {children}
    </h2>
  );
}

export function ModalContent({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-h-0 flex-1 overflow-y-auto px-6 py-5 text-sm text-zinc-600",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ModalFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-end gap-2 border-t border-zinc-100 px-6 py-4",
        className,
      )}
    >
      {children}
    </div>
  );
}

function XIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      className="size-4"
      aria-hidden="true"
    >
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}

function DangerIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 text-red-500"
      aria-hidden="true"
    >
      <path d="M7.13 2.64 1.27 12.5A1 1 0 0 0 2.14 14h11.72a1 1 0 0 0 .87-1.5L8.87 2.64a1 1 0 0 0-1.74 0Z" />
      <path d="M8 6.5V9.5M8 11v.5" />
    </svg>
  );
}

export type ConfirmModalProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  confirmDisabled?: boolean;
};

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  loading = false,
  confirmDisabled = false,
}: ConfirmModalProps) {
  const descriptionId = useId();
  return (
    <Modal open={open} onClose={onClose} size="sm">
      <ModalHeader>
        <div className="flex items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-red-50">
            <DangerIcon />
          </span>
          <ModalTitle>{title}</ModalTitle>
        </div>
      </ModalHeader>

      <ModalContent>
        <div id={descriptionId} data-ui-dialog-description="">
          {description}
        </div>
      </ModalContent>

      <ModalFooter>
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button
          variant="primary"
          className="bg-red-600 hover:bg-red-700 active:bg-red-800 focus-visible:ring-red-500/30"
          onClick={onConfirm}
          disabled={confirmDisabled || loading}
          loading={loading}
          data-overlay-autofocus=""
        >
          {confirmLabel}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
