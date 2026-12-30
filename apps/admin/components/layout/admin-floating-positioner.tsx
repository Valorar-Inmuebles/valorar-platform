"use client";

import { useEffect } from "react";
import { floatingPlacement } from "@/lib/layout/floating-placement";

const LOCAL_SELECTOR = ".admin-v2-options";
const baseHeights = new WeakMap<HTMLElement, number>();

function isFloatingPanel(element: HTMLElement) {
  return element.matches(LOCAL_SELECTOR);
}

function setStyle(element: HTMLElement, key: "top" | "bottom" | "left" | "right" | "width" | "maxHeight" | "marginTop" | "overflowY", value: string) {
  if (element.style[key] !== value) element.style[key] = value;
}

function positionPanel(panel: HTMLElement, trigger: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  const styles = getComputedStyle(panel);
  const rightAligned = panel.dataset.adminFloatingAlign === "end";
  const panelWidth = rightAligned
    ? panel.getBoundingClientRect().width
    : (panel.parentElement?.getBoundingClientRect().width ?? panel.getBoundingClientRect().width);
  if (!baseHeights.has(panel)) {
    baseHeights.set(panel, styles.maxHeight === "none" ? Infinity : parseFloat(styles.maxHeight));
  }
  const border = parseFloat(styles.borderTopWidth) + parseFloat(styles.borderBottomWidth);
  const placement = floatingPlacement({
    trigger: rect,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    contentHeight: panel.scrollHeight + border,
    maxHeight: baseHeights.get(panel) ?? Infinity,
    panelWidth,
    panelLeft: rightAligned ? rect.right - panelWidth : rect.left,
  });

  setStyle(panel, "maxHeight", `${Math.max(0, placement.maxHeight)}px`);
  setStyle(panel, "overflowY", "auto");
  const parent = panel.parentElement?.getBoundingClientRect();
  if (!parent) return;
  setStyle(panel, "marginTop", "0px");
  setStyle(panel, "top", placement.side === "bottom" ? `${parent.height + 6}px` : "auto");
  setStyle(panel, "bottom", placement.side === "top" ? `${parent.height + 6}px` : "auto");
  setStyle(panel, "width", `${placement.width}px`);
  setStyle(panel, "left", `${placement.left - parent.left}px`);
  if (rightAligned) setStyle(panel, "right", "auto");
}

/** Positions only Admin-local panels; shared portaled controls use useFloatingPanel. */
export function AdminFloatingPositioner() {
  useEffect(() => {
    let frame = 0;
    function update() {
      for (const panel of document.querySelectorAll<HTMLElement>(LOCAL_SELECTOR)) {
        const trigger = panel.dataset.adminFloatingAlign === "end"
          ? panel.parentElement
          : panel.parentElement?.querySelector<HTMLElement>("input");
        if (trigger) positionPanel(panel, trigger);
      }
    }
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; update(); });
    }
    const observer = new MutationObserver((mutations) => {
      if (mutations.some((mutation) =>
        (mutation.target instanceof HTMLElement && isFloatingPanel(mutation.target)) ||
        (mutation.type === "childList" && Array.from(mutation.addedNodes).some((node) =>
          node instanceof HTMLElement && (isFloatingPanel(node) || Boolean(node.querySelector(LOCAL_SELECTOR))))))) {
        schedule();
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, []);
  return null;
}
