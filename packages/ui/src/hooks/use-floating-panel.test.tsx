// @vitest-environment jsdom
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFloatingPanel } from "./use-floating-panel";

let host: HTMLDivElement;
let root: Root;
let triggerTop = 350;
let viewportHeight = 500;
const resized: Array<() => void> = [];

function Fixture() {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(12);
  const triggerRef = useRef<HTMLDivElement>(null);
  const { panelRef, panelStyle } = useFloatingPanel({
    open, onClose: () => setOpen(false), triggerRef, placement: "auto",
  });
  return <>
    <div ref={triggerRef} data-trigger="" />
    <button onClick={() => setOpen(true)}>Abrir</button>
    <button onClick={() => setCount(1)}>Filtrar</button>
    {open && panelStyle && <div ref={panelRef} role="listbox" style={panelStyle}>
      {Array.from({ length: count }, (_, n) => <div role="option" key={n}>Opción {n}</div>)}
    </div>}
  </>;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  triggerTop = 350;
  viewportHeight = 500;
  resized.length = 0;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: ResizeObserverCallback) { resized.push(() => callback([], this as ResizeObserver)); }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const top = this.dataset.trigger === "" ? triggerTop : 0;
    return { top, bottom: top + 32, left: 20, right: 320, width: 300, height: 32, x: 20, y: top, toJSON: () => ({}) };
  });
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("role") === "listbox" ? this.querySelectorAll('[role="option"]').length * 32 + 8 : 0;
  });
  vi.spyOn(window, "innerHeight", "get").mockImplementation(() => viewportHeight);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("floating panel geometry", () => {
  it("uses real height for upward placement, moves below after filtering, and follows scroll/resize", async () => {
    await act(async () => root.render(<Fixture />));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Abrir" })));
    const panel = screen.getByRole("listbox");
    await waitFor(() => expect(panel.style.top).toBe("90px"));
    expect(panel.style.maxHeight).toBe("256px");
    expect(panel.style.left).toBe("20px");
    expect(panel.style.width).toBe("300px");

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Filtrar" })));
    await act(async () => resized.at(-1)?.());
    await waitFor(() => expect(panel.style.top).toBe("386px"));
    expect(panel.style.maxHeight).toBe("106px");

    triggerTop = 380;
    await act(async () => fireEvent.scroll(window));
    expect(panel.style.top).toBe("416px");
    viewportHeight = 400;
    await act(async () => fireEvent(window, new Event("resize")));
    expect(panel.style.top).toBe("336px");
    expect(panel.style.maxHeight).toBe("256px");
  });
});
