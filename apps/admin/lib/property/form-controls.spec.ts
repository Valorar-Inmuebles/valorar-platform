// @vitest-environment jsdom
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyCatalogPicker } from "@/components/property/property-catalog-picker";
import { PropertyStructuredField } from "@/components/property/property-structured-field";
import { AdminQuantityInput } from "@/components/shared/admin-quantity-input";
import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";

let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const node = document.createElement("div");
  document.body.append(node);
  root = createRoot(node);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const groups: CatalogItem[] = [
  { id: "a", name: "Comodidades", isActive: true },
  { id: "b", name: "Servicios", isActive: true },
];
const features: CatalogItem[] = [
  { id: "pool", name: "Pileta", groupId: "a", isActive: true, synonyms: [{ term: "Piscina" }], applicability: [{ context: "PROPERTY", propertyType: "HOUSE", isActive: true }] },
  { id: "wifi", name: "Wi-Fi", groupId: "b", isActive: true, applicability: [{ context: "PROPERTY", propertyType: "HOUSE", isActive: true }] },
];

function PickerHarness() {
  const [selected, setSelected] = useState(new Set<string>());
  return createElement(PropertyCatalogPicker, { propertyType: "HOUSE", features, groups, sets: [], assignments: [], selected, onChange: setSelected });
}

describe("Admin Property controls", () => {
  it("renders the search icon inside the shared Input in both property flows", async () => {
    await act(async () => root.render(createElement(PickerHarness)));
    const search = screen.getByRole("searchbox", { name: "Buscar características por nombre o sinónimo" });
    const container = search.parentElement;
    const icon = container?.querySelector("span > svg");
    expect(container?.classList.contains("relative")).toBe(true);
    expect(search.classList.contains("pl-8")).toBe(true);
    expect(icon?.parentElement?.classList.contains("absolute")).toBe(true);
    expect(icon?.parentElement?.classList.contains("text-zinc-400")).toBe(true);
    expect(icon?.getAttribute("stroke")).toBe("currentColor");
  });

  it("offers A estrenar only in the Condición dropdown", async () => {
    const change = vi.fn();
    await act(async () => root.render(createElement(PropertyStructuredField, { field: "condition", value: "", onChange: change, disabled: false })));
    expect(screen.queryByRole("checkbox")).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Condición" })));
    await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: "A estrenar" })));
    expect(change).toHaveBeenCalledWith("NEW");
  });

  it("allows multiple expanded groups and preserves selections while searching synonyms", async () => {
    await act(async () => root.render(createElement(PickerHarness)));
    const sections = document.querySelectorAll("details");
    expect(sections[0]?.open).toBe(true);
    expect(sections[1]?.open).toBe(false);
    await act(async () => fireEvent.click(sections[1]!.querySelector("summary")!));
    expect(sections[0]?.open).toBe(true);
    expect(sections[1]?.open).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "Wi-Fi" })));
    expect(sections[1]?.textContent).toContain("1 seleccionadas");
    await act(async () => fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Piscina" } }));
    expect(document.querySelectorAll("details")).toHaveLength(1);
    expect(screen.getByText("Pileta")).toBeTruthy();
    await act(async () => fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } }));
    expect(document.querySelectorAll("details")[1]?.open).toBe(true);
    expect(screen.getByRole("checkbox", { name: "Wi-Fi" }).getAttribute("checked")).not.toBeNull();
    await act(async () => fireEvent.click(document.querySelectorAll("details")[1]!.querySelector("summary")!));
    expect(document.querySelectorAll("details")[1]?.open).toBe(false);
    await act(async () => fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Wi-Fi" } }));
    expect(document.querySelector("details")?.open).toBe(true);
    await act(async () => fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } }));
    expect(document.querySelectorAll("details")[1]?.open).toBe(false);
    expect(screen.getByRole("checkbox", { name: "Wi-Fi" }).getAttribute("checked")).not.toBeNull();
  });

  it("keeps historic quantities intact, limits manual entry, and uses non-submit step buttons", async () => {
    const change = vi.fn();
    await act(async () => root.render(createElement(AdminQuantityInput, { label: "Ambientes", value: "1234", onChange: change })));
    const input = screen.getByRole("textbox", { name: "Ambientes" }) as HTMLInputElement;
    expect(input.value).toBe("1234");
    expect(input.type).toBe("text");
    expect(screen.getByRole("button", { name: "Sumar Ambientes" }).getAttribute("type")).toBe("button");
    await act(async () => root.render(createElement(AdminQuantityInput, { label: "Ambientes", value: "999", onChange: change })));
    expect(screen.getByRole("button", { name: "Sumar Ambientes" }).hasAttribute("disabled")).toBe(true);
    await act(async () => fireEvent.change(input, { target: { value: "1000" } }));
    expect(change).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Restar Ambientes" })));
    expect(change).toHaveBeenCalledWith("998");
  });
});
