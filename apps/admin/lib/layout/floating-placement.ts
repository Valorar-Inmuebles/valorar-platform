export type FloatingPlacementInput = {
  trigger: { top: number; bottom: number; left: number; right: number };
  viewport: { width: number; height: number };
  contentHeight: number;
  maxHeight: number;
  panelWidth: number;
  panelLeft: number;
  gap?: number;
  margin?: number;
};

export function floatingPlacement({
  trigger,
  viewport,
  contentHeight,
  maxHeight,
  panelWidth,
  panelLeft,
  gap = 6,
  margin = 8,
}: FloatingPlacementInput) {
  const below = Math.max(0, viewport.height - trigger.bottom - gap - margin);
  const above = Math.max(0, trigger.top - gap - margin);
  const desiredHeight = Math.min(contentHeight, maxHeight);
  const side = desiredHeight <= below || (desiredHeight > above && below >= above)
    ? "bottom" as const
    : "top" as const;
  const availableHeight = side === "bottom" ? below : above;
  const height = Math.min(desiredHeight, availableHeight);
  const width = Math.min(panelWidth, Math.max(0, viewport.width - 2 * margin));
  const left = Math.max(margin, Math.min(panelLeft, viewport.width - width - margin));
  const top = side === "bottom" ? trigger.bottom + gap : trigger.top - gap - height;
  return { side, top, left, width, maxHeight: availableHeight };
}
