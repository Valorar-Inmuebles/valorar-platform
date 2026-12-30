// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, waitFor, within } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@repo/ui/toast";
import { PropertyForm } from "@/components/property/property-form";
import { detailProperty } from "./detail-context.fixture";

const actions = vi.hoisted(() => ({
  createPropertyAction: vi.fn(), updatePropertyAction: vi.fn(),
  replacePropertyFeatureAssignmentsAction: vi.fn(),
}));
vi.mock("@/lib/api/property-actions", () => ({
  createPropertyAction: actions.createPropertyAction,
  updatePropertyAction: actions.updatePropertyAction,
}));
vi.mock("@/lib/api/property-feature-actions", () => ({
  replacePropertyFeatureAssignmentsAction: actions.replacePropertyFeatureAssignmentsAction,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => createElement("a", { href }, children) }));
vi.mock("@/components/property/property-location-fields", () => ({ PropertyLocationFields: () => null }));
vi.mock("@/components/property/property-location-map", () => ({ PropertyLocationMap: () => null }));

let root: Root;
const property = {
  ...detailProperty, propertyType: "HOUSE" as const, title: "Casa", slug: "casa-test",
  countryId: "ar", provinceId: "province", localityId: "locality",
  rooms: 0, bathrooms: 2, orientation: "NORTH" as const, layout: "FRONT" as const,
  coveredArea: 80, lotFront: 12,
};

async function renderForm(props: Parameters<typeof PropertyForm>[0]) {
  await act(async () => root.render(createElement(ToastProvider, null, createElement(PropertyForm, props))));
}

async function chooseType(label: string) {
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Tipo" })));
  await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: label })));
}

async function submit() {
  await act(async () => fireEvent.submit(screen.getByLabelText(/^Título/).closest("form")!));
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  actions.createPropertyAction.mockReset().mockResolvedValue({ ok: true, id: "new" });
  actions.updatePropertyAction.mockReset().mockResolvedValue({ ok: true });
  actions.replacePropertyFeatureAssignmentsAction.mockReset().mockResolvedValue({ ok: true });
  const node = document.createElement("div");
  document.body.append(node);
  root = createRoot(node);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("PropertyForm G1", () => {
  it("applies the selected type during creation while preserving the shared section layout", async () => {
    await renderForm({ mode: "create" });
    expect(screen.getByText("Distribución")).toBeTruthy();
    await chooseType("Terreno");
    expect(screen.getByText("Distribución")).toBeTruthy();
    expect(screen.getByLabelText("Superficie del terreno (m²)")).toBeTruthy();
    expect(screen.queryByLabelText("Superficie cubierta (m²)")).toBeNull();
    expect(screen.getByLabelText("Orientación")).toBeTruthy();
    expect(screen.queryByLabelText("Condición")).toBeNull();
    await chooseType("Departamento");
    expect(screen.getByText("Distribución")).toBeTruthy();
    expect(screen.getByLabelText("Dormitorios")).toBeTruthy();
    expect(screen.queryByLabelText("Frente (m)")).toBeNull();
  });

  it("shows legacy non-applicable values including zero and PATCHes only explicit edits", async () => {
    await renderForm({ mode: "edit", property: { ...property, propertyType: "LAND", condition: "GOOD", rooms: 0, coveredArea: 80 } });
    expect(screen.getByText("Distribución")).toBeTruthy();
    const details = screen.getByTestId("property-additional-fields") as HTMLDetailsElement;
    expect(details.open).toBe(false);
    await act(async () => fireEvent.click(within(details).getByText("Datos adicionales")));
    expect((within(details).getByLabelText("Ambientes") as HTMLInputElement).value).toBe("0");
    expect((within(details).getByLabelText("Superficie cubierta (m²)") as HTMLInputElement).value).toBe("80");
    await submit();
    expect(actions.updatePropertyAction).not.toHaveBeenCalled();
    await act(async () => fireEvent.change(within(details).getByLabelText("Superficie cubierta (m²)"), { target: { value: "" } }));
    expect(within(details).getByLabelText("Superficie cubierta (m²)")).toBeTruthy();
    await submit();
    expect(actions.updatePropertyAction).toHaveBeenLastCalledWith(property.id, { coveredArea: null });
  });

  it("confirms a type change with affected fields, cancels safely, restores values when returning", async () => {
    await renderForm({ mode: "edit", property });
    await chooseType("Terreno");
    const modal = screen.getByRole("dialog");
    expect(within(modal).getByText("Ambientes")).toBeTruthy();
    expect(within(modal).getByText("Baños")).toBeTruthy();
    expect(within(modal).queryByText("Dormitorios")).toBeNull();
    await act(async () => fireEvent.click(within(modal).getByRole("button", { name: "Cancelar" })));
    expect(screen.getByLabelText("Ambientes")).toBeTruthy();
    await submit();
    expect(actions.updatePropertyAction).not.toHaveBeenCalled();
    await chooseType("Terreno");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cambiar tipo y conservar datos" })));
    expect(screen.getByText("Distribución")).toBeTruthy();
    const details = screen.getByTestId("property-additional-fields") as HTMLDetailsElement;
    await act(async () => fireEvent.click(within(details).getByText("Datos adicionales")));
    expect((within(details).getByLabelText("Ambientes") as HTMLInputElement).value).toBe("0");
    await submit();
    expect(actions.updatePropertyAction).toHaveBeenLastCalledWith(property.id, { propertyType: "LAND" });
    await chooseType("Casa");
    expect((screen.getByLabelText("Ambientes") as HTMLInputElement).value).toBe("0");
    expect(screen.getByLabelText("Baños")).toBeTruthy();
  });

  it("keeps garage options selected when changing type, without silently replacing assignments", async () => {
    await renderForm({ mode: "edit", property: { ...property, propertyType: "GARAGE", rooms: null },
      featureCatalog: [{ id: "fija", slug: "cochera-fija", name: "Cochera fija", category: "GENERAL", isActive: true, sortOrder: 20, createdAt: "2026-01-01", updatedAt: "2026-01-01" }],
      featureAssignments: [{ featureId: "fija", slug: "cochera-fija", name: "Cochera fija", category: "GENERAL", value: null }],
    });
    expect(screen.getByLabelText("Fija")).toBeTruthy();
    await chooseType("Terreno");
    expect(within(screen.getByRole("dialog")).getByText("Tipo de cochera")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cambiar tipo y conservar datos" })));
    expect(within(screen.getByTestId("property-additional-fields")).getByLabelText("Fija")).toBeTruthy();
    await submit();
    expect(actions.updatePropertyAction).toHaveBeenLastCalledWith(property.id, { propertyType: "LAND" });
    expect(actions.replacePropertyFeatureAssignmentsAction).not.toHaveBeenCalled();
    await chooseType("Cochera");
    expect((screen.getByLabelText("Fija") as HTMLInputElement).checked).toBe(true);
  });
});
