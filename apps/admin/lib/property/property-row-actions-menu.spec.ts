// @vitest-environment jsdom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@repo/ui/toast";
import { PropertyRowActions } from "@/components/property/property-row-actions";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean }) =>
    createElement("a", { href, ...props, "data-prefetch": prefetch }, children),
}));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function renderActions(isActive: boolean, canArchive: boolean, canRestore: boolean) {
  await act(async () => root.render(createElement(ToastProvider, null,
    createElement(PropertyRowActions, {
      property: { id: "property-1", title: "Casa", isActive },
      publicUrl: null,
      capabilities: { canEdit: true, canArchive, canRestore },
    }),
  )));
}

describe("Admin V2 property row menu", () => {
  it.each([
    [true, true, false, "Archivar propiedad"],
    [false, false, true, "Restaurar propiedad"],
  ] as const)("shows the permitted lifecycle action for active=%s", async (active, canArchive, canRestore, label) => {
    await renderActions(active, canArchive, canRestore);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Más acciones de la propiedad" })));
    expect(screen.getByRole("menuitem", { name: label })).toBeTruthy();
  });

  it("does not expose a lifecycle menu without its capability", async () => {
    await renderActions(true, false, false);
    expect(screen.queryByRole("button", { name: "Más acciones de la propiedad" })).toBeNull();
  });
});
