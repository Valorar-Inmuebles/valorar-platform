// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@repo/ui/toast";
import { PropertyForm } from "@/components/property/property-form";

const actions = vi.hoisted(() => ({
  create: vi.fn(), update: vi.fn(), progress: vi.fn(), listing: vi.fn(), status: vi.fn(), price: vi.fn(), primary: vi.fn(), navigate: vi.fn(),
}));
vi.mock("@/lib/api/property-actions", () => ({ createPropertyAction: actions.create, updatePropertyAction: actions.update, readPropertyDraftProgressAction: actions.progress }));
vi.mock("@repo/ui/toast", () => ({ ToastProvider: ({ children }: { children: React.ReactNode }) => children, useToast: () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }) }));
vi.mock("@/lib/api/property-listing-actions", () => ({ createPropertyListingAction: actions.listing, updatePropertyListingAction: actions.status }));
vi.mock("@/lib/api/property-price-actions", () => ({ createPropertyPriceAction: actions.price, markPropertyPricePrimaryAction: actions.primary }));
vi.mock("@/lib/api/property-feature-actions", () => ({ replacePropertyFeatureAssignmentsAction: vi.fn() }));
vi.mock("@/lib/property/form", async importOriginal => ({ ...(await importOriginal<typeof import("./form")>()), validatePropertyFormFields: () => ({}) }));
vi.mock("@/components/property/property-location-fields", () => ({ PropertyLocationFields: () => null }));
vi.mock("@/components/property/property-location-map", () => ({ PropertyLocationMap: () => null }));
vi.mock("next/link", () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => createElement("a", { href }, children) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: actions.navigate, refresh: vi.fn() }) }));

let root: Root;
let operations: Array<{ id: string; listingType: "SALE" | "RENT"; status: "DRAFT" | "CLOSED";
  prices: Array<{ id: string; currency: "ARS" | "USD"; amount: number; label: string | null; isPrimary: boolean }> }>;
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  operations = [];
  actions.create.mockResolvedValue({ ok: true, id: "property-1" });
  actions.update.mockResolvedValue({ ok: true });
  actions.progress.mockImplementation(async () => ({ ok: true, operations: structuredClone(operations) }));
  actions.listing.mockImplementation(async (_id, payload: { listingType: "SALE" | "RENT" }) => {
    const id = `listing-${payload.listingType}`;
    operations.push({ id, listingType: payload.listingType, status: "DRAFT", prices: [] });
    return { ok: true, id };
  });
  actions.status.mockImplementation(async (_id, listingId: string, payload: { status: "CLOSED" }) => {
    operations.find(item => item.id === listingId)!.status = payload.status;
    return { ok: true };
  });
  actions.price.mockImplementation(async (_id, listingId: string, payload: { currency: "ARS" | "USD"; amount: number; label?: string }) => {
    const prices = operations.find(item => item.id === listingId)!.prices;
    const id = `price-${payload.currency}`;
    prices.push({ id, currency: payload.currency, amount: payload.amount, label: payload.label ?? null, isPrimary: prices.length === 0 });
    return { ok: true, id };
  });
  actions.primary.mockImplementation(async (_id, listingId: string, priceId: string) => {
    operations.find(item => item.id === listingId)!.prices.forEach(price => { price.isPrimary = price.id === priceId; });
    return { ok: true };
  });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(createElement(ToastProvider, null, createElement(PropertyForm, { mode: "create" }))));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function select(label: string, option: string) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: label })));
  await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: option })));
}

describe("wizard commercial persistence", () => {
  it.each([["Venta", "Vendida", "SALE"], ["Alquiler", "Alquilada", "RENT"]] as const)(
    "creates %s already %s without activating or requiring a previous publication", async (operation, closed, type) => {
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar comercialización" })));
      await select("Tipo de operación", operation);
      await select("Estado comercial", closed);
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar" })));
       expect(screen.getByText(closed).className).toContain("admin-badge-sm");
       expect(screen.getByText(/0 precios/)).toBeTruthy();
      await act(async () => fireEvent.submit(document.querySelector("form")!));
      expect(actions.create).toHaveBeenCalledTimes(1);
      expect(actions.listing).toHaveBeenCalledWith("property-1", expect.objectContaining({ listingType: type }));
      expect(actions.status).toHaveBeenCalledWith("property-1", `listing-${type}`, { status: "CLOSED" });
      expect(actions.price).not.toHaveBeenCalled();
      expect(actions.navigate).not.toHaveBeenCalled();
      expect(operations[0]!.status).toBe("CLOSED");
      await act(async () => fireEvent.submit(document.querySelector("form")!));
      expect(actions.create).toHaveBeenCalledTimes(1);
      expect(actions.listing).toHaveBeenCalledTimes(1);
      expect(actions.status).toHaveBeenCalledTimes(1);
    },
  );

  it("reconciles an interrupted close without duplicating the property or the operation", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar comercialización" })));
    await select("Tipo de operación", "Venta");
    await select("Estado comercial", "Vendida");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar" })));
    actions.status.mockResolvedValueOnce({ ok: false, error: "interrumpido" });
    await act(async () => fireEvent.submit(document.querySelector("form")!));
    expect(operations[0]!.status).toBe("DRAFT");
    await act(async () => fireEvent.submit(document.querySelector("form")!));
    expect(actions.create).toHaveBeenCalledTimes(1);
    expect(actions.listing).toHaveBeenCalledTimes(1);
    expect(operations[0]!.status).toBe("CLOSED");
  });

  it("persists the chosen primary currency and labels, reconciling both on retry", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar comercialización" })));
    await select("Tipo de operación", "Venta");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar precio" })));
    await act(async () => fireEvent.change(screen.getByLabelText(/^Monto/), { target: { value: "100000" } }));
    await select("Moneda", "USD");
    await act(async () => fireEvent.change(screen.getByLabelText("Etiqueta del precio"), { target: { value: "Contado" } }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar precio" })));
    await act(async () => fireEvent.change(screen.getAllByLabelText(/^Monto/)[1]!, { target: { value: "200000" } }));
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: "Moneda" })[1]!));
    await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: "ARS" })));
    await act(async () => fireEvent.click(screen.getByRole("radio", { name: /Precio 2/ })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar" })));
    await act(async () => fireEvent.submit(document.querySelector("form")!));
    expect(actions.price).toHaveBeenCalledTimes(2);
    expect(actions.price).toHaveBeenCalledWith("property-1", "listing-SALE", expect.objectContaining({ currency: "USD", label: "Contado" }));
    expect(actions.primary).toHaveBeenCalledWith("property-1", "listing-SALE", "price-ARS");
    expect(operations[0]!.prices.find(price => price.isPrimary)?.currency).toBe("ARS");
    await act(async () => fireEvent.submit(document.querySelector("form")!));
    expect(actions.price).toHaveBeenCalledTimes(2);
    expect(actions.primary).toHaveBeenCalledTimes(1);
  });
});
