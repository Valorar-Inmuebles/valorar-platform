// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, waitFor, within } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeoCatalogManager } from "@/components/platform/geo-catalog-manager";
import { CATALOG_TABS, type CatalogItem, type CatalogLevel } from "@/lib/api/types/geo-catalog";
import { geoCatalogOptionsAction } from "@/lib/api/geo-catalog-actions";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@repo/ui/toast", () => ({ useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }) }));
vi.mock("@/lib/api/geo-catalog-actions", () => ({
  geoCatalogOptionsAction: vi.fn(),
  geoCatalogImpactAction: vi.fn(),
  geoCatalogCreateAction: vi.fn(),
  geoCatalogUpdateAction: vi.fn(),
}));

let root: Root;
let host: HTMLDivElement;
const data = { items: [], total: 45, page: 1, limit: 20 };
const selected = () => new URL(router.push.mock.lastCall![0] as string, "http://localhost").searchParams;

async function render(level: CatalogLevel, filters: Record<string, string> = {}, page = 1, items: CatalogItem[] = []) {
  await act(async () => root.render(createElement(GeoCatalogManager, {
    level, filters, data: { ...data, page, items }, ready: true,
  })));
  const more = screen.getByRole("button", { name: "Más filtros" });
  if (more.getAttribute("aria-expanded") === "false" && level !== "countries") {
    await act(async () => fireEvent.click(more));
  }
}

async function choose(field: string, option: string) {
  await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: field })));
  await waitFor(() => expect(screen.getByRole("listbox", { name: `Opciones de ${field.toLowerCase()}` })).toBeTruthy());
  await act(async () => fireEvent.click(within(screen.getByRole("listbox", { name: `Opciones de ${field.toLowerCase()}` })).getByRole("option", { name: option })));
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  router.push.mockReset();
  vi.mocked(geoCatalogOptionsAction).mockImplementation(async (level, parent) => {
    if (level === "countries") return [{ id: "ar", name: "Argentina" }];
    if (level === "provinces" && parent === "ar") return [
      { id: "ba", name: "Buenos Aires" }, { id: "caba", name: "Capital Federal" },
    ];
    return [{ id: "department", name: "Departamento" }];
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("Geo catalog navigation", () => {
  it("automatically selects the sole country without leaving Localidades, then clears only descendants", async () => {
    await render("localities", { q: "norte", sort: "createdAt", direction: "desc", page: "2" });
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(selected().get("level")).toBe("localities");
    expect(selected().get("countryId")).toBe("ar");
    expect(selected().get("q")).toBe("norte");
    expect(selected().get("page")).toBeNull();

    await render("localities", { level: "localities", countryId: "ar", countryIdName: "Argentina", provinceId: "ba", provinceIdName: "Buenos Aires", departmentId: "department", departmentIdName: "Departamento", parentId: "department", q: "norte", sort: "createdAt", direction: "desc" });
    await choose("Provincia", "Capital Federal");
    expect(selected().get("level")).toBe("localities");
    expect(selected().get("countryId")).toBe("ar");
    expect(selected().get("provinceId")).toBe("caba");
    expect(selected().get("departmentId")).toBeNull();
    expect(selected().get("parentId")).toBeNull();
    expect(selected().get("q")).toBe("norte");
    expect(selected().get("sort")).toBe("createdAt");
  });

  it("keeps the selected hierarchy while navigating all six tabs, searching, sorting, paging and clearing", async () => {
    const filters = { level: "localities", countryId: "ar", countryIdName: "Argentina", provinceId: "ba", provinceIdName: "Buenos Aires", departmentId: "department", departmentIdName: "Departamento", parentId: "department", page: "2", q: "viejo" };
    for (const tab of CATALOG_TABS) {
      await render("localities", filters);
      await act(async () => fireEvent.click(screen.getByRole("tab", { name: tab.label })));
      expect(selected().get("level")).toBe(tab.value);
      expect(selected().get("countryId")).toBe("ar");
      expect(selected().get("provinceId")).toBe("ba");
      expect(selected().get("page")).toBeNull();
      expect(selected().get("parentId")).toBe(tab.value === "provinces" ? "ar" : tab.value === "departments" ? "ba" : tab.value === "localities" ? "department" : null);
    }
    await render("localities", filters, 2);
    await act(async () => fireEvent.change(screen.getByRole("searchbox", { name: "Buscar por nombre" }), { target: { value: "nuevo" } }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Buscar" })));
    expect(selected().get("level")).toBe("localities");
    expect(selected().get("q")).toBe("nuevo");
    expect(selected().get("page")).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Alta" })));
    expect(selected().get("sort")).toBe("createdAt");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Siguiente" })));
    expect(selected().get("page")).toBe("3");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" })));
    expect(selected().get("level")).toBe("localities");
    expect(selected().get("provinceId")).toBeNull();
  });

  it("keeps CABA's real locality parent and V1 province filtering when switching tabs", async () => {
    const filters = { level: "subneighborhoods", countryId: "ar", countryIdName: "Argentina", provinceId: "caba", provinceIdName: "Capital Federal", departmentId: "comuna", departmentIdName: "Comuna", localityId: "palermo", localityIdName: "Palermo", parentId: "palermo" };
    await render("subneighborhoods", filters);
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Barrios" })));
    expect(selected().get("level")).toBe("neighborhoods");
    expect(selected().get("parentId")).toBe("comuna");
    await render("neighborhoods", { ...filters, level: "neighborhoods", parentId: "comuna" });
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Subbarrios / Zonas" })));
    expect(selected().get("parentId")).toBe("palermo");
    await render("localities", { ...filters, level: "localities", catalog: "V2", parentId: "comuna" });
    const navigationCount = router.push.mock.calls.length;
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Catálogo" })));
    await act(async () => fireEvent.mouseDown(screen.getByRole("option", { name: "Históricas V1 (consulta)" })));
    await waitFor(() => expect(router.push.mock.calls.length).toBeGreaterThan(navigationCount));
    expect(selected().get("level")).toBe("localities");
    expect(selected().get("catalog")).toBe("V1");
    expect(selected().get("parentId")).toBe("caba");
    expect(selected().get("departmentId")).toBeNull();
  });

  it("shows every linked official barrio beside the CABA commune and in its dependent filter", async () => {
    const filters = { countryId: "ar", countryIdName: "Argentina", provinceId: "caba", provinceIdName: "Capital Federal" };
    vi.mocked(geoCatalogOptionsAction).mockImplementation(async (level) => level === "departments" ? [
      { id: "comuna-1", name: "Comuna 1", localities: [{ name: "MONSERRAT" }, { name: "PUERTO MADERO" }, { name: "SAN NICOLAS" }] },
    ] : []);
    await render("departments", filters, 1, [{ id: "comuna-1", name: "Comuna 1", slug: "comuna-1", createdAt: new Date().toISOString(), localities: [{ name: "MONSERRAT" }, { name: "PUERTO MADERO" }, { name: "SAN NICOLAS" }], provenance: [] }]);
    expect(screen.getByText("Barrios: Monserrat, Puerto Madero, San Nicolás")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Buscar por comuna o barrio" })).toHaveProperty("placeholder", "Número de comuna o nombre del barrio");
    await render("neighborhoods", filters);
    await choose("Partido / Departamento / Comuna", "Comuna 1 · Monserrat, Puerto Madero, San Nicolás");
    expect(selected().get("departmentId")).toBe("comuna-1");
    expect(selected().get("departmentIdName")).toBe("Comuna 1 · Monserrat, Puerto Madero, San Nicolás");
  });

  it("formats locality names in the catalog without changing their source values", async () => {
    const locality: CatalogItem = { id: "lanus", name: "LANUS ESTE", slug: "lanus-este", createdAt: new Date().toISOString(), provenance: [] };
    await render("localities", { countryId: "ar", provinceId: "ba", provinceIdName: "Buenos Aires" }, 1, [locality]);
    expect(screen.getByText("Lanús Este")).toBeTruthy();
    expect(locality.name).toBe("LANUS ESTE");
  });

  it("keeps numeric API order in CABA's dependent commune filter", async () => {
    vi.mocked(geoCatalogOptionsAction).mockImplementation(async (level) => level === "departments" ? [
      { id: "1", name: "Comuna 1", localities: [{ name: "SAN NICOLAS" }] },
      { id: "2", name: "Comuna 2", localities: [{ name: "RECOLETA" }] },
      { id: "10", name: "Comuna 10", localities: [{ name: "VELEZ SARSFIELD" }] },
    ] : []);
    await render("neighborhoods", { countryId: "ar", countryIdName: "Argentina", provinceId: "caba", provinceIdName: "Capital Federal" });
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Partido / Departamento / Comuna" })));
    const options = await waitFor(() => within(screen.getByRole("listbox", { name: "Opciones de partido / departamento / comuna" })).getAllByRole("option"));
    expect(options.map((option) => option.textContent)).toEqual([
      "Comuna 1 · San Nicolás", "Comuna 2 · Recoleta", "Comuna 10 · Vélez Sarsfield",
    ]);
  });
});
