// @vitest-environment jsdom
import { act, createElement, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyCommercializationDrafts } from "@/components/property/property-commercialization-drafts";
import { PropertyCommercialCard } from "@/components/property/property-commercial-card";
import type { CommercialDraft } from "./commercial-drafts";

vi.mock("@repo/ui/side-panel", () => {
  const Wrapper = ({ children }: { children: ReactNode }) => createElement("div", null, children);
  return {
    SidePanel: ({ open, children }: { open: boolean; children: ReactNode }) => open ? createElement(Wrapper, null, children) : null,
    SidePanelHeader: Wrapper, SidePanelContent: Wrapper, SidePanelFooter: Wrapper,
    SidePanelTitle: Wrapper, SidePanelDescription: Wrapper,
  };
});

function Harness() {
  const [drafts, setDrafts] = useState<CommercialDraft[]>([]);
  return createElement(PropertyCommercializationDrafts, { drafts, onChange: setDrafts });
}

let root: Root;
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  const node = document.createElement("div");
  document.body.append(node);
  root = createRoot(node);
  await act(async () => root.render(createElement(Harness)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("Commercial drafts UX", () => {
  it("shows exactly one independent web visibility badge for each decision", async () => {
    const renderCard = async (publicationEnabled: boolean, visible: boolean) => {
      await act(async () => root.render(createElement(PropertyCommercialCard, {
        listingType: "SALE", status: "ACTIVE", primaryPrice: "USD 10.000", count: 1,
        isFeatured: false, publicationEnabled, visible,
      })));
    };
    await renderCard(false, false);
    expect(screen.getByText("Disponible")).toBeTruthy();
    expect(screen.getByText("No publicada")).toBeTruthy();
    expect(screen.queryByText("Sin publicar")).toBeNull();
    await renderCard(true, true);
    expect(screen.getByText("Visible en web")).toBeTruthy();
    expect(screen.queryByText("Publicación habilitada")).toBeNull();
    await renderCard(true, false);
    expect(screen.getByText("Publicación bloqueada · revisar requisitos")).toBeTruthy();
    expect(screen.queryByText("No publicada")).toBeNull();
  });
  it("keeps fields neutral until confirm and shows linked errors for each missing price input", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar comercialización" })));
    expect(document.querySelectorAll("[aria-invalid='true']")).toHaveLength(0);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar precio" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar" })));
    const invalid = Array.from(document.querySelectorAll<HTMLElement>("[aria-invalid='true']"));
    expect(invalid.length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText("Ingresá un monto válido.")).toBeTruthy();
    expect(screen.getByText("Seleccioná una moneda.")).toBeTruthy();
    expect(invalid.every(control => Boolean(control.getAttribute("aria-describedby") && document.getElementById(control.getAttribute("aria-describedby")!)))).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(invalid[0]));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Tipo de operación" })));
    await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: "Alquiler" })));
    expect(screen.queryByText("Seleccioná un tipo de publicación.")).toBeNull();
  });
  it("starts empty and confirms the first operation through the same sidepanel used to edit it", async () => {
    expect(screen.getByText(/Sin comercializaciones/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tipo de operación" })).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar comercialización" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar" })));
    expect(screen.getByText("Seleccioná un tipo de publicación.")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Tipo de operación" })));
    await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: "Alquiler" })));
    const fields = ["Tipo de operación", "Estado comercial", "Expensas", "Moneda de expensas"];
    expect(Array.from(document.querySelectorAll("label")).map(label => label.textContent?.replace("*", "").trim()).filter(label => fields.includes(label ?? ""))).toEqual(fields);
    expect(screen.getByRole("button", { name: "Estado comercial" }).textContent).toContain("En preparación");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Estado comercial" })));
    expect(screen.getByRole("option", { name: "Alquilada" })).toBeTruthy();
    await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: "Alquilada" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar" })));
    expect(screen.getByText("Alquiler")).toBeTruthy();
    expect(screen.getByText("Alquilada").className).toContain("admin-badge-sm");
    expect(screen.getByText("No publicada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Más opciones de Alquiler/ })).toBeNull();
    const remove = screen.getByRole("button", { name: "Quitar borrador de Alquiler" });
    expect(remove.hasAttribute("title")).toBe(false);
    await act(async () => fireEvent.focusIn(remove));
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe("Quitar borrador de Alquiler");
    await act(async () => fireEvent.focusOut(remove));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Editar comercialización de Alquiler" })));
    expect(screen.getByRole("button", { name: "Tipo de operación" }).textContent).toContain("Alquiler");
    expect(screen.getByRole("button", { name: "Estado comercial" }).textContent).toContain("Alquilada");
  });
  it("removes only the local draft without closing a persisted operation", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Agregar comercialización" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Tipo de operación" })));
    await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: "Venta" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirmar" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Quitar borrador de Venta" })));
    expect(screen.getByText(/Sin comercializaciones/)).toBeTruthy();
  });
});
