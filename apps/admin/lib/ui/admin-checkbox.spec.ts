// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AdminCheckbox } from "@/components/shared/admin-checkbox";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => { if (root) act(() => root!.unmount()); host?.remove(); root = undefined; host = undefined; });

describe("AdminCheckbox", () => {
  it("preserva semántica nativa, selección de formulario y estado indeterminado", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(createElement("form", null,
      createElement(AdminCheckbox, { name: "features", value: "a", indeterminate: true, "aria-label": "Seleccionar todas" }),
      createElement(AdminCheckbox, { name: "features", value: "b", checked: true, disabled: true, readOnly: true, "aria-label": "No disponible" }),
    )));
    const [first, second] = host.querySelectorAll<HTMLInputElement>("input");
    expect(first!.indeterminate).toBe(true);
    expect(first!.getAttribute("aria-label")).toBe("Seleccionar todas");
    expect(second!.disabled).toBe(true);
    act(() => { first!.click(); });
    expect(new FormData(host.querySelector("form")!).getAll("features")).toEqual(["a"]);
  });
});
