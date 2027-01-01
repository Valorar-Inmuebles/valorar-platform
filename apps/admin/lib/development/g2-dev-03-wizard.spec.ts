// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DevelopmentForm } from "@/components/development/development-form";
import { DevelopmentPublicationControl, DevelopmentPublicationProvider } from "@/components/development/development-publication-control";
import type { AdminDevelopment } from "@/lib/api/types/development";

const state = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), features: vi.fn(), read: vi.fn(), decide: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api/development-actions", () => ({ createDevelopmentAction: state.create, updateDevelopmentAction: state.update,
  readDevelopmentPublicationAction: state.read, decideDevelopmentPublicationAction: state.decide }));
vi.mock("@/lib/api/development-feature-actions", () => ({ replaceDevelopmentFeatureAssignmentsAction: state.features }));
vi.mock("@/lib/development/form", async importOriginal => ({ ...(await importOriginal<typeof import("./form")>()), validateDevelopmentFormValues: () => null, validateDevelopmentCommercializationFormValues: () => null }));
vi.mock("@/components/property/property-location-fields", () => ({ PropertyLocationFields: ({ onChange, errors }: { onChange: (value: object) => void; errors: Record<string, string> }) =>
  createElement("div", null,
    createElement("button", { type: "button", onClick: () => onChange({ countryId: "ar", provinceId: "caba", provinceName: "Capital Federal", departmentId: "comuna-7", departmentName: "Comuna 7", localityId: "flores", localityName: "Flores", neighborhoodId: "", neighborhoodName: "" }) }, "Elegir Flores"),
    ...Object.entries(errors).map(([field, message]) => createElement("p", { key: field, "data-error-field": field }, message))) }));
vi.mock("@/components/shared/admin-location-editor", () => ({ AdminLocationEditor: ({ onConfirm }: { onConfirm: (coordinates: object) => void }) =>
  createElement("button", { type: "button", onClick: () => onConfirm({ latitude: "-34.6300000", longitude: "-58.4600000" }) }, "Confirmar punto") }));
vi.mock("@repo/ui/toast", () => ({ useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push, refresh: state.refresh }) }));
vi.mock("next/link", () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => createElement("a", { href }, children) }));

let root: Root;
const assignments = [{ featureId: "historic", name: "Histórica", slug: "historica", category: "GENERAL" as const, value: "valor previo" }];
const catalogProps = {
  catalog: [], groups: [], sets: [],
  features: [{ id: "pool", name: "Piscina", slug: "piscina", category: "AMENITY", isActive: true, ruleState: "LEGACY" }],
};
const editDevelopment = {
  id: "dev-1", title: "Torre", slug: "torre", shortDescription: "Resumen", description: "Descripción",
  city: "Ciudad", isActive: true, hasParkingSpaces: false,
  countryId: "ar", provinceId: "caba", localityId: "palermo", localityName: "Palermo",
} as AdminDevelopment;

async function render(mode: "create" | "edit" = "create") {
  await act(async () => root.render(createElement(DevelopmentForm, {
    ...catalogProps, key: mode, mode, ...(mode === "edit" ? { development: editDevelopment, assignments } : {}),
  })));
}

function selectPool() {
  const checkbox = screen.getByText("Piscina").closest("label")?.querySelector("input");
  expect(checkbox).toBeTruthy();
  fireEvent.click(checkbox!);
}

function assertComposition() {
  const form = document.querySelector("#development-form")!;
  const sections = [...form.children];
  const locationIndex = sections.findIndex(section => [...section.querySelectorAll("h2")].some(title => title.textContent === "Ubicación"));
  const features = form.querySelector("#caracteristicas")!;
  const commercial = form.querySelector("#comercializacion")!;
  const footer = form.querySelector("button[type='submit']")!.parentElement!;
  expect(locationIndex).toBeGreaterThan(0);
  expect(sections.indexOf(commercial)).toBeLessThan(locationIndex);
  expect(sections.indexOf(features)).toBe(locationIndex + 1);
  expect(sections.indexOf(footer)).toBe(sections.length - 1);
  expect(document.querySelectorAll("form")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Guardar características" })).toBeNull();
}
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  state.create.mockResolvedValue({ ok: true, id: "dev-1" });
  state.update.mockResolvedValue({ ok: true });
  state.features.mockResolvedValue({ ok: true });
  state.read.mockResolvedValue({ ok: true, development: editDevelopment, hasCoverImage: true });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await render();
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("G2-DEV-03 development wizard", () => {
  it("renders the real catalog after location in create and edit, before general actions", async () => {
    assertComposition();
    expect(screen.getByText("Piscina")).toBeTruthy();
    await render("edit");
    assertComposition();
    expect(screen.getByText("Histórica")).toBeTruthy();
    expect(screen.getByText("Piscina")).toBeTruthy();
  });

  it("persists a choice made without an ID before saving, advancing or reviewing publication", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Elegir Flores" })));
    await act(async () => selectPool());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar borrador" })));
    expect(state.create).toHaveBeenCalledTimes(1);
    expect(state.features).toHaveBeenCalledWith("dev-1", { features: [{ featureId: "pool" }] });
    expect(state.push).toHaveBeenCalledWith("/emprendimientos/dev-1");
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Unidades" })));
    expect(state.push).toHaveBeenCalledWith("/emprendimientos/dev-1/tipologias");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar borrador" })));
    expect(state.features).toHaveBeenCalledTimes(1);
    expect(state.create).toHaveBeenCalledTimes(1);
  });

  it("blocks navigation and publication after a partial feature failure; retries with the same ID and draft", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Elegir Flores" })));
    await act(async () => selectPool());
    state.features.mockResolvedValueOnce({ ok: false, error: "Error temporal" });
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Unidades" })));
    expect(state.create).toHaveBeenCalledTimes(1);
    expect(state.push).not.toHaveBeenCalled();
    expect(screen.getByText("Piscina").closest("label")?.querySelector("input")?.checked).toBe(true);
    expect(screen.getByText(/faltan características/)).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Imágenes" })));
    expect(state.create).toHaveBeenCalledTimes(1);
    expect(state.features).toHaveBeenCalledTimes(2);
    expect(state.push).toHaveBeenCalledWith("/emprendimientos/dev-1/imagenes");
  });

  it("keeps pending edit features and historical values on failure, then saves before review", async () => {
    await render("edit");
    await act(async () => selectPool());
    state.features.mockResolvedValueOnce({ ok: false, error: "Error temporal" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" })));
    expect(state.features).toHaveBeenCalledWith("dev-1", { features: [
      { featureId: "historic", value: "valor previo" }, { featureId: "pool" },
    ] });
    expect(state.update).not.toHaveBeenCalled();
    expect(state.push).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Unidades" })));
    expect(state.features).toHaveBeenCalledTimes(2);
    expect(state.push).toHaveBeenCalledWith("/emprendimientos/dev-1/tipologias");
  });

  it("does not repeat an already confirmed general PATCH after a feature failure", async () => {
    await render("edit");
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText("Torre Palermo"), { target: { value: "Torre renovada" } });
      selectPool();
    });
    state.features.mockResolvedValueOnce({ ok: false, error: "Error temporal" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" })));
    expect(state.update).toHaveBeenCalledTimes(1);
    expect(state.features).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" })));
    expect(state.update).toHaveBeenCalledTimes(1);
    expect(state.features).toHaveBeenCalledTimes(2);
  });
  it("confirms a map point without sending partial GEO IDs, and sends complete IDs when changing barrio", async () => {
    await render("edit");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar punto" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" })));
    expect(state.update).toHaveBeenLastCalledWith("dev-1", { latitude: -34.63, longitude: -58.46 });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Elegir Flores" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" })));
    expect(state.update).toHaveBeenLastCalledWith("dev-1", expect.objectContaining({
      countryId: "ar", provinceId: "caba", departmentId: "comuna-7", localityId: "flores",
    }));
  });
  it("shows catalog integrity errors at the geographical field and keeps the edit draft for correction", async () => {
    await render("edit");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Elegir Flores" })));
    state.update.mockResolvedValueOnce({ ok: false, field: "localityId", error: "Seleccioná una localidad o barrio vigente del catálogo V2." });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" })));
    expect(document.querySelector('[data-error-field="localityId"]')?.textContent).toContain("catálogo V2");
    expect(state.push).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Elegir Flores" })));
    expect(document.querySelector('[data-error-field="localityId"]')).toBeNull();
  });

  it("does not open the edit publication review until pending characteristics have saved", async () => {
    await act(async () => root.render(createElement(DevelopmentPublicationProvider, null,
      createElement(DevelopmentPublicationControl, { development: editDevelopment, hasCoverImage: true, canEdit: true }),
      createElement(DevelopmentForm, { ...catalogProps, mode: "edit", development: editDevelopment, assignments }))));
    await act(async () => selectPool());
    state.features.mockResolvedValueOnce({ ok: false, error: "Error temporal" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar en web" })));
    expect(state.features).toHaveBeenCalledTimes(1);
    expect(state.read).not.toHaveBeenCalled();
    expect(state.decide).not.toHaveBeenCalled();
    expect(screen.getByText("Piscina").closest("label")?.querySelector("input")?.checked).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar en web" })));
    expect(state.features).toHaveBeenCalledTimes(2);
    expect(state.read).toHaveBeenCalledTimes(1);
    expect(state.create).not.toHaveBeenCalled();
  });

  it("blocks the create publication path on feature failure, then reuses the created ID", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Elegir Flores" })));
    const button = document.createElement("button");
    button.type = "submit";
    button.setAttribute("form", "development-form");
    button.setAttribute("data-publication-intent", "review");
    button.textContent = "Publicar en web";
    document.body.append(button);
    await act(async () => selectPool());
    state.features.mockResolvedValueOnce({ ok: false, error: "Error temporal" });
    await act(async () => fireEvent.click(button));
    expect(state.push).not.toHaveBeenCalled();
    expect(state.create).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(button));
    expect(state.create).toHaveBeenCalledTimes(1);
    expect(state.features).toHaveBeenCalledTimes(2);
    expect(state.push).toHaveBeenCalledWith("/emprendimientos/dev-1?publication=review");
  });
  it("exposes three ordered steps; saves the draft before entering Unidades without creating twice", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Elegir Flores" })));
    expect([...document.querySelectorAll('[role="tab"]')].map(node => node.textContent)).toEqual(["Datos generales", "Unidades", "Imágenes"]);
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Unidades" })));
    expect(state.create).toHaveBeenCalledTimes(1);
    expect(state.push).toHaveBeenCalledWith("/emprendimientos/dev-1/tipologias");
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Imágenes" })));
    expect(state.create).toHaveBeenCalledTimes(1);
    expect(state.push).toHaveBeenCalledWith("/emprendimientos/dev-1/imagenes");
  });

  it("does not navigate or retry creation after a response without a known ID", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Elegir Flores" })));
    state.create.mockResolvedValueOnce({ ok: true });
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Unidades" })));
    expect(screen.getByText(/Comprobá el listado antes de reintentar/)).toBeTruthy();
    expect(state.push).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Imágenes" })));
    expect(state.create).toHaveBeenCalledTimes(1);
  });
});
