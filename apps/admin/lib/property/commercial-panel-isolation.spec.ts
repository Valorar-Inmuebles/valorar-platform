// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyForm } from "@/components/property/property-form";
import { detailListings, detailProperty } from "./detail-context.fixture";

const actions = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), listing: vi.fn(), price: vi.fn() }));
const nav = vi.hoisted(() => ({ query: "edit=listing-1" }));
vi.mock("@/lib/api/property-actions", () => ({ createPropertyAction: actions.create, updatePropertyAction: actions.update }));
vi.mock("@/lib/api/property-listing-actions", () => ({ createPropertyListingAction: actions.listing, updatePropertyListingAction: vi.fn() }));
vi.mock("@/lib/api/commercialization-client", () => ({ createPriceCommercializationClient: actions.price }));
vi.mock("@/lib/api/property-feature-actions", () => ({ replacePropertyFeatureAssignmentsAction: vi.fn() }));
vi.mock("@/components/property/property-location-fields", () => ({ PropertyLocationFields: () => null }));
vi.mock("@/components/property/property-location-map", () => ({ PropertyLocationMap: () => null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/propiedades/property-1",
  useSearchParams: () => new URLSearchParams(nav.query),
}));
vi.mock("next/link", () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => createElement("a", { href }, children) }));
vi.mock("@repo/ui/toast", () => ({ useToast: () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }) }));

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.clearAllMocks();
  nav.query = "edit=listing-1";
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function render(mode: "create" | "edit", withListing = false) {
  await act(async () => root.render(createElement(PropertyForm, mode === "create" ? { mode } : {
    mode, property: detailProperty,
    commercialization: { propertyId: detailProperty.id, propertySlug: detailProperty.slug,
      canEdit: true, activationFacts: { propertyIsActive: true, imageCount: 0, hasCoverImage: false },
      listings: withListing ? detailListings : [], pricesByListingId: {}, publishabilityByListingId: {} },
  })));
}
const general = () => host.querySelector<HTMLFormElement>("form")!;
const panel = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
async function open() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar comercialización" })));
  await waitFor(() => expect(panel()).toBeTruthy());
  expect(panel().querySelector("form")?.parentElement?.closest("form")).toBeNull();
  expect(general().contains(panel())).toBe(false);
}
async function chooseSale() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Tipo de operación" })));
  await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: "Venta" })));
}

describe("independent property and SidePanel form submits", () => {
  it("opens the existing commercial SidePanel from the property-level publication guidance", async () => {
    nav.query = "addCommercialization=1";
    await render("edit");
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Agregar comercialización" })).toBeTruthy());
    expect(actions.create).not.toHaveBeenCalled();
  });
  it.each(["click", "keyboard"] as const)("confirms a valid commercial draft from an empty property by %s without validating/saving the parent", async method => {
    await render("create");
    await open();
    await chooseSale();
    const confirm = screen.getByRole("button", { name: "Confirmar" });
    expect(confirm.getAttribute("form")).toBe("commercial-draft-form");
    if (method === "click") await act(async () => fireEvent.click(confirm));
    else {
      confirm.focus();
      await act(async () => userEvent.keyboard("{Enter}"));
    }
    expect(screen.getByText("Venta")).toBeTruthy();
    await waitFor(() => expect(panel()).toBeFalsy());
    expect(general().querySelectorAll("[aria-invalid='true']")).toHaveLength(0);
    expect(actions.create).not.toHaveBeenCalled();
    expect(actions.update).not.toHaveBeenCalled();
    expect(actions.listing).not.toHaveBeenCalled();
  });

  it("keeps invalid panel errors and focus inside the panel, leaving previously visible parent errors intact on cancel", async () => {
    await render("create");
    await act(async () => fireEvent.submit(general()));
    const parentErrors = general().querySelectorAll("[aria-invalid='true']").length;
    expect(parentErrors).toBeGreaterThan(0);
    await open();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar" })));
    expect(panel().querySelectorAll("[aria-invalid='true']").length).toBeGreaterThan(0);
    expect(general().querySelectorAll("[aria-invalid='true']")).toHaveLength(parentErrors);
    await waitFor(() => expect(panel().contains(document.activeElement)).toBe(true));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancelar" })));
    expect(general().querySelectorAll("[aria-invalid='true']")).toHaveLength(parentErrors);
    expect(actions.create).not.toHaveBeenCalled();
  });

  it("validates the parent when saving a draft or advancing to Imágenes", async () => {
    await render("create");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar borrador" })));
    expect(general().querySelectorAll("[aria-invalid='true']").length).toBeGreaterThan(0);
    expect(actions.create).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Imágenes" })));
    expect(general().querySelectorAll("[aria-invalid='true']").length).toBeGreaterThan(0);
    expect(actions.create).not.toHaveBeenCalled();
  });

  it("isolates edit panel submission and keeps the edit property form untouched", async () => {
    await render("edit");
    await open();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar" })));
    expect(panel().querySelectorAll("[aria-invalid='true']").length).toBeGreaterThan(0);
    expect(general().querySelectorAll("[aria-invalid='true']")).toHaveLength(0);
    expect(actions.update).not.toHaveBeenCalled();
    expect(actions.listing).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancelar" })));
    await waitFor(() => expect(panel()).toBeFalsy());
    await act(async () => fireEvent.submit(general()));
    expect(actions.update).not.toHaveBeenCalled();
  });

  it("keeps the persisted listing and its price SidePanel submits outside the property form", async () => {
    await render("edit", true);
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Venta" })).toBeTruthy());
    const listingForm = document.getElementById("listing-commercial-form") as HTMLFormElement;
    expect(general().contains(listingForm)).toBe(false);
    // The extra commercial requirement is invalid only inside the listing panel.
    await act(async () => fireEvent.change(screen.getByLabelText("Expensas"), { target: { value: "100" } }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar" })));
    expect(listingForm.querySelector("[aria-invalid='true']")).toBeTruthy();
    expect(general().querySelectorAll("[aria-invalid='true']")).toHaveLength(0);
    expect(actions.update).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar precio" })));
    await waitFor(() => expect(document.getElementById("property-price-form")).toBeTruthy());
    const priceForm = document.getElementById("property-price-form") as HTMLFormElement;
    expect(general().contains(priceForm)).toBe(false);
    await act(async () => fireEvent.submit(priceForm));
    expect(priceForm.querySelectorAll("[aria-invalid='true']")).toHaveLength(2);
    expect(general().querySelectorAll("[aria-invalid='true']")).toHaveLength(0);
    expect(actions.update).not.toHaveBeenCalled();
    expect(actions.price).not.toHaveBeenCalled();
  });
});
