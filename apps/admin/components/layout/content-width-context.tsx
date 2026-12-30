"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

type ContentWidth = "boxed" | "full";
const STORAGE_KEY = "valorar-admin-content-width";
const ContentWidthContext = createContext<{
  width: ContentWidth;
  toggle: () => void;
} | null>(null);

export function ContentWidthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [width, setWidth] = useState<ContentWidth>(pathname === "/" ? "boxed" : "full");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "boxed" || saved === "full") setWidth(saved);
    } catch { /* Storage may be unavailable in private browsing. */ }
  }, []);
  function toggle() {
    setWidth((current) => {
      const next = current === "boxed" ? "full" : "boxed";
      try { localStorage.setItem(STORAGE_KEY, next); } catch { /* Keep the in-memory preference. */ }
      return next;
    });
  }
  return <ContentWidthContext.Provider value={{ width, toggle }}>{children}</ContentWidthContext.Provider>;
}

export function useContentWidth() {
  const context = useContext(ContentWidthContext);
  if (!context) throw new Error("ContentWidthProvider missing");
  return context;
}
