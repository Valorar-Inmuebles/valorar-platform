"use client";

import { cloneElement, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactElement } from "react";
import { createPortal } from "react-dom";

/** Action tooltip: plain text, portal-positioned to escape clipped cards and tables. */
export function Tooltip({ content, children }: { content: string; children: ReactElement<HTMLAttributes<HTMLElement>> }) {
  const id = useId();
  const trigger = useRef<HTMLElement | null>(null);
  const bubble = useRef<HTMLDivElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const clear = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; }, []);
  const hide = useCallback(() => { clear(); setOpen(false); setPosition(null); }, [clear]);

  const update = useCallback(() => {
    if (!trigger.current || !bubble.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const width = bubble.current.offsetWidth;
    const height = bubble.current.offsetHeight;
    const above = rect.top >= height + 12 || rect.top >= window.innerHeight - rect.bottom;
    setPosition({
      left: Math.max(width / 2 + 8, Math.min(window.innerWidth - width / 2 - 8, rect.left + rect.width / 2)),
      top: above ? rect.top - 8 : rect.bottom + 8,
      above,
    });
  }, []);
  useLayoutEffect(() => { if (open) update(); }, [open, content, update]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update, true); window.removeEventListener("resize", update); };
  }, [open, update]);
  useEffect(() => clear, [clear]);
  if (!content.trim() || !isValidElement(children)) return children;
  const child = children.props;
  const describedBy = [child["aria-describedby"], open ? id : null].filter(Boolean).join(" ") || undefined;
  return <>
    {cloneElement(children, {
      "aria-describedby": describedBy,
      onMouseEnter: event => { child.onMouseEnter?.(event); if (event.defaultPrevented) return;
        trigger.current = event.currentTarget; clear(); timer.current = setTimeout(() => setOpen(true), 400); },
      onMouseLeave: event => { child.onMouseLeave?.(event); hide(); },
      onFocus: event => { child.onFocus?.(event); if (event.defaultPrevented) return;
        trigger.current = event.currentTarget; clear(); setOpen(true); },
      onBlur: event => { child.onBlur?.(event); hide(); },
      onClick: event => { child.onClick?.(event); hide(); },
      onKeyDown: event => { child.onKeyDown?.(event); if (event.key === "Escape") hide(); },
    })}
    {open && createPortal(<div ref={bubble} id={id} role="tooltip"
      className="pointer-events-none fixed z-[100] w-max max-w-[min(220px,calc(100vw-16px))] rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs font-normal leading-snug text-zinc-700 shadow-md"
      style={{ left: position?.left ?? -9999, top: position?.top ?? -9999,
        transform: position?.above ? "translate(-50%, -100%)" : "translateX(-50%)",
        visibility: position ? "visible" : "hidden" }}>
      {content}
    </div>, document.body)}
  </>;
}
