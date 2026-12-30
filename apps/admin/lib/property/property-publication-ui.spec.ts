// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyPublicationAction, PropertyPublicationProvider, PropertyPublicationSaveRegistration } from "@/components/property/property-publication-control";
import { PropertyForm } from "@/components/property/property-form";
import { rememberInitialPublication } from "./initial-publication-session";
import { detailListings, detailPrices, detailProperty } from "./detail-context.fixture";

const api = vi.hoisted(() => ({ read: vi.fn(), update: vi.fn(), refresh: vi.fn(), push: vi.fn(), saveProperty: vi.fn() }));
vi.mock("@/lib/api/property-publication-actions", () => ({ readPropertyPublicationAction: api.read }));
vi.mock("@/lib/api/property-listing-actions", () => ({ updatePropertyListingAction: api.update }));
vi.mock("@/lib/api/property-actions", () => ({ updatePropertyAction: api.saveProperty }));
vi.mock("@/components/property/property-location-fields", () => ({ PropertyLocationFields: () => null }));
vi.mock("@/components/property/property-location-map", () => ({ PropertyLocationMap: () => null }));
vi.mock("@repo/ui/toast", () => ({ useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: api.refresh, push: api.push }) }));
vi.mock("next/link", () => ({ default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => createElement("a", { href, ...props }, children) }));

let root: Root;
let host: HTMLDivElement;
let listings: typeof detailListings;
let images = 1;
let cover = true;
let saved: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  window.sessionStorage.clear();
  listings = [
    { ...detailListings[0]!, publicationEnabled: false, publicationDecidedAt: null, publishedAt: null },
    { ...detailListings[0]!, id: "listing-2", listingType: "RENT", publicationEnabled: false, publicationDecidedAt: null, publishedAt: null },
  ];
  images = 1;
  cover = true;
  saved = vi.fn(async () => "property-1");
  api.read.mockImplementation(async () => ({ ok: true, data: {
    propertyId: "property-1", slug: "test-property", propertyIsActive: true, imageCount: images, hasCoverImage: cover,
    canEdit: true,
    operations: listings.map(listing => ({ listing, prices: [
      { ...detailPrices[0]!, listingId: listing.id },
    ] })),
  } }));
  api.update.mockImplementation(async (_id: string, listingId: string, payload: { publicationEnabled: boolean }) => {
    listings = listings.map(listing => listing.id === listingId ?
      { ...listing, publicationEnabled: payload.publicationEnabled, publicationDecidedAt: "2026-12-28T00:00:00Z" } : listing);
    return { ok: true };
  });
  api.saveProperty.mockResolvedValue({ ok: true });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function render(withSave = true) {
  await act(async () => root.render(createElement(PropertyPublicationProvider, { propertyId: "property-1" },
    createElement("div", {},
      createElement(PropertyPublicationAction, { propertyId: "property-1", canEdit: true }),
      withSave && createElement(PropertyPublicationSaveRegistration, { onSave: saved }),
    ))));
}
async function open() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar en web" })));
  await waitFor(() => expect(screen.getByRole("dialog", { name: "Publicación de la propiedad" })).toBeTruthy());
}

async function renderEditForm() {
  await act(async () => root.render(createElement(PropertyPublicationProvider, { propertyId: "property-1" },
    createElement("div", {}, createElement(PropertyPublicationAction, { propertyId: "property-1", canEdit: true }),
      createElement(PropertyForm, { mode: "edit", property: detailProperty })))));
}

describe("visible property-level publication", () => {
  it("validates and saves edited property data before reviewing publication; failed saves stop the flow", async () => {
    await act(async () => root.render(createElement(PropertyPublicationProvider, { propertyId: "property-1" },
      createElement("div", {}, createElement(PropertyPublicationAction, { propertyId: "property-1", canEdit: true }),
        createElement(PropertyForm, { mode: "edit", property: detailProperty })))));
    const title = host.querySelector<HTMLInputElement>('input[placeholder="Departamento en Palermo"]')!;
    await act(async () => fireEvent.change(title, { target: { value: "Título modificado" } }));
    api.saveProperty.mockResolvedValueOnce({ ok: false, error: "No se guardó" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar en web" })));
    expect(api.saveProperty).toHaveBeenCalledWith("property-1", expect.objectContaining({ title: "Título modificado" }));
    expect(api.read).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar en web" })));
    expect(api.read).toHaveBeenCalledTimes(1);
    expect(api.saveProperty.mock.invocationCallOrder[1]).toBeLessThan(api.read.mock.invocationCallOrder[0]!);
    expect(api.update).not.toHaveBeenCalled();
  });

  it("does not read or publish when saving pending form edits fails", async () => {
    saved.mockResolvedValue(null);
    await render();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar en web" })));
    expect(saved).toHaveBeenCalledTimes(1);
    expect(api.read).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not expose stale selections when refreshing the authorized snapshot fails", async () => {
    await render(false);
    await open();
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: "Cerrar" }).at(-1)!));
    api.read.mockRejectedValueOnce(new Error("No se pudo leer el estado"));
    await act(async () => fireEvent.click(host.querySelector("button")!));
    expect(screen.getByRole("alert").textContent).toContain("No se pudo leer el estado");
    expect(screen.queryByRole("button", { name: "Publicar seleccionadas" })).toBeNull();
    expect(api.update).not.toHaveBeenCalled();
  });

  it("saves before opening, reports missing operations and missing cover, and keeps publication explicit", async () => {
    listings = [];
    cover = false;
    await render();
    await open();
    expect(saved).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Agregá al menos una comercialización/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Agregar comercialización" }).getAttribute("href")).toContain("?addCommercialization=1#comercializacion");
    expect(screen.getByText(/Falta definir una portada/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a Imágenes" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Publicar seleccionadas" }).hasAttribute("disabled")).toBe(true);
    expect(api.update).not.toHaveBeenCalled();
  });

  it("preselects only apt undecided operations, permits unchecking, and publishes only selected", async () => {
    listings[1] = { ...listings[1]!, publicationDecidedAt: "2026-12-27T00:00:00Z" };
    rememberInitialPublication("property-1", ["listing-1", "listing-2"]);
    await render();
    await open();
    expect((screen.getByRole("checkbox", { name: "Publicar Venta" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("checkbox", { name: "Publicar Alquiler" }) as HTMLInputElement).checked).toBe(false);
    await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "Publicar Venta" })));
    expect(screen.getByRole("button", { name: "Publicar seleccionadas" }).hasAttribute("disabled")).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "Publicar Alquiler" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar seleccionadas" })));
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    expect(api.update).toHaveBeenCalledWith("property-1", "listing-2", { publicationEnabled: true }, "test-property");
    expect(screen.getByText("Alquiler: Publicada.")).toBeTruthy();
    expect(host.textContent).toContain("Gestionar publicación");
  });

  it("does not auto-select an operation that becomes eligible after its initial review", async () => {
    rememberInitialPublication("property-1", ["listing-1", "listing-2"]);
    let rentHasPrice = false;
    api.read.mockImplementation(async () => ({ ok: true, data: {
      propertyId: "property-1", slug: "test-property", propertyIsActive: true, imageCount: 1, hasCoverImage: true, canEdit: true,
      operations: listings.map(listing => ({ listing,
        prices: listing.id === "listing-2" && !rentHasPrice ? [] : [{ ...detailPrices[0]!, listingId: listing.id }],
      })),
    } }));
    await render(false);
    await open();
    expect((screen.getByRole("checkbox", { name: "Publicar Alquiler" }) as HTMLInputElement).disabled).toBe(true);
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: "Cerrar" }).at(-1)!));
    rentHasPrice = true;
    await act(async () => fireEvent.click(host.querySelector("button")!));
    expect((screen.getByRole("checkbox", { name: "Publicar Alquiler" }) as HTMLInputElement).checked).toBe(false);
    expect(api.update).not.toHaveBeenCalled();
  });

  it("preselects new eligible operations at the first review after adding images and a cover", async () => {
    rememberInitialPublication("property-1", ["listing-1", "listing-2"]);
    images = 0;
    cover = false;
    await render(false);
    await open();
    expect((screen.getByRole("checkbox", { name: "Publicar Venta" }) as HTMLInputElement).checked).toBe(false);
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: "Cerrar" }).at(-1)!));
    images = 1;
    cover = true;
    await act(async () => fireEvent.click(host.querySelector("button")!));
    expect((screen.getByRole("checkbox", { name: "Publicar Venta" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("checkbox", { name: "Publicar Alquiler" }) as HTMLInputElement).checked).toBe(true);
    expect(api.update).not.toHaveBeenCalled();
  });

  it("shows partial results by operation and retries only the still-unpublished selection", async () => {
    rememberInitialPublication("property-1", ["listing-1", "listing-2"]);
    api.update.mockImplementationOnce(async () => {
      listings[0] = { ...listings[0]!, publicationEnabled: true };
      return { ok: true };
    }).mockResolvedValueOnce({ ok: false, error: "Falló Alquiler" });
    await render(false);
    await open();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar seleccionadas" })));
    expect(screen.getByText("Venta: Publicada.")).toBeTruthy();
    expect(screen.getByText("Alquiler: Falló Alquiler")).toBeTruthy();
    expect((screen.getByRole("checkbox", { name: "Publicar Alquiler" }) as HTMLInputElement).checked).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar seleccionadas" })));
    expect(api.update).toHaveBeenCalledTimes(3);
    expect(api.update).toHaveBeenLastCalledWith("property-1", "listing-2", { publicationEnabled: true }, "test-property");
    expect(listings.every(listing => listing.publicationEnabled)).toBe(true);
  });

  it("requires a fresh read after an uncertain write before another attempt", async () => {
    rememberInitialPublication("property-1", ["listing-1", "listing-2"]);
    await render(false);
    await open();
    api.read.mockRejectedValueOnce(new Error("lectura interrumpida"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar seleccionadas" })));
    expect(screen.getByText(/El resultado no está confirmado/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Publicar seleccionadas" }).hasAttribute("disabled")).toBe(true);
    expect(api.update).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Comprobar estado" })));
    expect(screen.queryByText(/El resultado no está confirmado/)).toBeNull();
    expect(screen.getByRole("button", { name: "Publicar seleccionadas" }).hasAttribute("disabled")).toBe(false);
    expect(screen.queryByRole("checkbox", { name: "Publicar Venta" })).toBeNull();
  });

  it("keeps an incomplete operation blocked, then explicitly confirms withdrawing one or all", async () => {
    rememberInitialPublication("property-1", ["listing-1", "listing-2"]);
    // The incomplete AVAILABLE listing lacks a principal; RESERVED needs no price.
    api.read.mockImplementation(async () => ({ ok: true, data: {
      propertyId: "property-1", slug: "test-property", propertyIsActive: true, imageCount: images, hasCoverImage: cover, canEdit: true,
      operations: listings.map(listing => ({ listing, prices: listing.id === "listing-1" ? [] : [] })),
    } }));
    listings[1] = { ...listings[1]!, status: "RESERVED" };
    await render(false);
    await open();
    expect((screen.getByRole("checkbox", { name: "Publicar Venta" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("checkbox", { name: "Publicar Alquiler" }) as HTMLInputElement).checked).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publicar seleccionadas" })));
    expect(api.update).toHaveBeenCalledWith("property-1", "listing-2", { publicationEnabled: true }, "test-property");
    expect(screen.getByRole("button", { name: "Retirar" })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retirar" })));
    expect(screen.getByText(/Los estados comerciales, precios/)).toBeTruthy();
    expect(api.update).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar retirada" })));
    expect(api.update).toHaveBeenCalledTimes(2);
    expect(api.update).toHaveBeenLastCalledWith("property-1", "listing-2", { publicationEnabled: false }, "test-property");
    listings[0] = { ...listings[0]!, status: "RESERVED", publicationEnabled: true };
    listings[1] = { ...listings[1]!, publicationEnabled: true };
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: "Cerrar" }).at(-1)!));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(async () => fireEvent.click(host.querySelector("button")!));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retirar toda la propiedad" })));
    expect(api.update).toHaveBeenCalledTimes(2);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar retirada" })));
    expect(api.update).toHaveBeenCalledTimes(4);
    expect(listings.every(listing => !listing.publicationEnabled)).toBe(true);
  });
});

describe("Datos generales to Imágenes", () => {
  it("shows field validation and focuses the first invalid field from the footer action", async () => {
    await renderEditForm();
    const title = host.querySelector<HTMLInputElement>('input[placeholder="Departamento en Palermo"]')!;
    await act(async () => fireEvent.change(title, { target: { value: "" } }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Administrar imágenes" })));
    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(api.saveProperty).not.toHaveBeenCalled();
    expect(api.push).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(title));
  });
  it.each(["bottom", "tab"])("saves edits once and advances by %s without publishing", async (source) => {
    await renderEditForm();
    const title = host.querySelector<HTMLInputElement>('input[placeholder="Departamento en Palermo"]')!;
    await act(async () => fireEvent.change(title, { target: { value: "Título revisado" } }));
    if (source === "bottom") await act(async () => fireEvent.click(screen.getByRole("button", { name: "Administrar imágenes" })));
    else await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Imágenes" })));
    expect(api.saveProperty).toHaveBeenCalledTimes(1);
    expect(api.saveProperty).toHaveBeenCalledWith("property-1", expect.objectContaining({ title: "Título revisado" }));
    expect(api.push).toHaveBeenCalledWith("/propiedades/property-1/imagenes");
    expect(api.update).not.toHaveBeenCalled();
    expect(screen.getByText("Cargando imágenes…", { selector: "p[role=status]" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cargando imágenes…" })).toHaveProperty("disabled", true);
  });

  it("advances without a PATCH when the existing property has no changes", async () => {
    await renderEditForm();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Administrar imágenes" })));
    expect(api.saveProperty).not.toHaveBeenCalled();
    expect(api.push).toHaveBeenCalledWith("/propiedades/property-1/imagenes");
  });

  it("blocks repeated submits and publication while saving, then recovers fields after a failed save", async () => {
    let finish!: (result: { ok: boolean; error?: string }) => void;
    api.saveProperty.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await renderEditForm();
    const title = host.querySelector<HTMLInputElement>('input[placeholder="Departamento en Palermo"]')!;
    await act(async () => fireEvent.change(title, { target: { value: "Cambios pendientes" } }));
    act(() => fireEvent.click(screen.getByRole("button", { name: "Administrar imágenes" })));
    expect(screen.getByText("Guardando propiedad…", { selector: "p[role=status]" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardando propiedad…" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Publicar en web" })).toHaveProperty("disabled", true);
    expect(title).toHaveProperty("disabled", true);
    act(() => fireEvent.submit(host.querySelector("form")!));
    expect(api.saveProperty).toHaveBeenCalledTimes(1);
    await act(async () => finish({ ok: false, error: "No se guardaron los cambios" }));
    expect(api.push).not.toHaveBeenCalled();
    expect(title.value).toBe("Cambios pendientes");
    expect(title).toHaveProperty("disabled", false);
    expect(screen.getByRole("button", { name: "Administrar imágenes" })).toHaveProperty("disabled", false);
  });
});
