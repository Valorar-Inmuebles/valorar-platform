// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tooltip } from "./tooltip";

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  vi.useRealTimers();
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("action tooltip", () => {
  it("keeps a single trigger, shows Spanish text in a portal on focus, and retains the action", async () => {
    const click = vi.fn();
    await act(async () => root.render(<div className="overflow-hidden"><Tooltip content="Editar propiedad">
      <button type="button" aria-label="Editar propiedad" onClick={click}>✎</button>
    </Tooltip></div>));
    const button = host.querySelector("button")!;
    expect(host.querySelectorAll("button")).toHaveLength(1);
    expect(button.hasAttribute("title")).toBe(false);
    await act(async () => fireEvent.focusIn(button));
    const bubble = document.body.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(bubble.textContent).toBe("Editar propiedad");
    expect(host.contains(bubble)).toBe(false);
    expect(button.getAttribute("aria-describedby")).toBe(bubble.id);
    await act(async () => fireEvent.click(button));
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it("uses a hover delay, updates its message and closes on blur or Escape", async () => {
    vi.useFakeTimers();
    await act(async () => root.render(<Tooltip content="Publicar"><button aria-label="Publicar">●</button></Tooltip>));
    const button = host.querySelector("button")!;
    await act(async () => fireEvent.mouseOver(button));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    await act(async () => vi.advanceTimersByTime(400));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Publicar");
    await act(async () => root.render(<Tooltip content="Retirar publicación"><button aria-label="Retirar publicación">●</button></Tooltip>));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Retirar publicación");
    await act(async () => fireEvent.keyDown(button, { key: "Escape" }));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    await act(async () => fireEvent.focusIn(button));
    expect(document.querySelector('[role="tooltip"]')).toBeTruthy();
    await act(async () => fireEvent.focusOut(button));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
});
