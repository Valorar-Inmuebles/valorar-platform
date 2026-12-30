"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { overlayCoordinator } from "../lib/overlay-coordinator";

const FLOATING_PANEL_GAP_PX = 4;
const VIEWPORT_PADDING_PX = 8;
const MAX_AUTO_HEIGHT_PX = 256;

export type FloatingPanelStyle = {
  top: number;
  left: number;
  width: number;
  maxHeight?: number;
};

type UseFloatingPanelOptions = {
  open: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
  tabBehavior?: "dismiss" | "navigate";
  placement?: "bottom" | "auto";
};

export function useFloatingPanel({
  open,
  onClose,
  triggerRef,
  tabBehavior = "dismiss",
  placement = "bottom",
}: UseFloatingPanelOptions) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<FloatingPanelStyle | null>(null);
  const positioned = style !== null;
  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  });

  const recalc = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const below = Math.max(0, window.innerHeight - VIEWPORT_PADDING_PX - rect.bottom - FLOATING_PANEL_GAP_PX);
    const above = Math.max(0, rect.top - VIEWPORT_PADDING_PX - FLOATING_PANEL_GAP_PX);
    const contentHeight = panelRef.current?.scrollHeight ?? MAX_AUTO_HEIGHT_PX;
    const desiredHeight = Math.min(MAX_AUTO_HEIGHT_PX, contentHeight);
    const placeAbove = placement === "auto" && below < desiredHeight && above > below;
    const available = placeAbove ? above : below;
    const maxHeight = Math.min(MAX_AUTO_HEIGHT_PX, available);
    const next: FloatingPanelStyle = {
      top: placeAbove
        ? rect.top - FLOATING_PANEL_GAP_PX - Math.min(contentHeight, maxHeight)
        : rect.bottom + FLOATING_PANEL_GAP_PX,
      left: rect.left,
      width: rect.width,
      ...(placement === "auto" ? { maxHeight } : {}),
    };
    setStyle((previous) =>
      previous?.top === next.top && previous.left === next.left &&
      previous.width === next.width && previous.maxHeight === next.maxHeight
        ? previous : next,
    );
  }, [placement, triggerRef]);

  useLayoutEffect(() => {
    if (open) recalc();
    else setStyle(null);
  }, [open, recalc, positioned]);

  useLayoutEffect(() => {
    if (!open || !positioned || !panelRef.current || !triggerRef.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(recalc);
    observer.observe(panelRef.current);
    observer.observe(triggerRef.current);
    return () => observer.disconnect();
  }, [open, positioned, recalc, triggerRef]);

  useEffect(() => {
    if (!open) return;

    window.addEventListener("scroll", recalc, true);
    window.addEventListener("resize", recalc);

    return () => {
      window.removeEventListener("scroll", recalc, true);
      window.removeEventListener("resize", recalc);
    };
  }, [open, recalc]);

  useLayoutEffect(() => {
    const root = panelRef.current;
    if (!open || !positioned || !root) return;
    return overlayCoordinator(root.ownerDocument).register({
      root,
      host: root,
      trigger: triggerRef.current,
      modal: false,
      tabBehavior,
      onClose: () => closeRef.current(),
    });
  }, [open, positioned, triggerRef, tabBehavior]);

  const panelStyle: CSSProperties | null = style
    ? {
        position: "fixed",
        top: style.top,
        left: style.left,
        width: style.width,
        maxHeight: style.maxHeight,
      }
    : null;

  return { panelRef, panelStyle };
}
