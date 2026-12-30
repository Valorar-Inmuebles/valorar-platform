// @vitest-environment jsdom
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, waitFor, within } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyLocationFields, type PropertyLocationValue } from "@/components/property/property-location-fields";
import {
  getProvinces, getV2Countries, getV2Departments, getV2CabaNeighborhoods,
   getV2Localities, getV2Neighborhoods, getV2SubNeighborhoods, getV2SubNeighborhood,
  getV2Locality,
} from "@/lib/api/geo-client";

vi.mock("@/lib/api/geo-client", () => ({
  getProvinces: vi.fn(), getV2Countries: vi.fn(), getV2Departments: vi.fn(),
  getV2CabaNeighborhoods: vi.fn(), getV2Localities: vi.fn(),
   getV2Neighborhoods: vi.fn(), getV2SubNeighborhoods: vi.fn(), getV2SubNeighborhood: vi.fn(), getV2Locality: vi.fn(),
}));

let host: HTMLDivElement;
let root: Root;
const initial: PropertyLocationValue = {
  countryId: "ar", provinceId: "caba", provinceName: "Capital Federal",
  departmentId: "", departmentName: "", localityId: "", localityName: "",
  neighborhoodId: "", neighborhoodName: "",
};

function Fixture({ initialValue = initial }: { initialValue?: PropertyLocationValue }) {
  const [value, setValue] = useState(initialValue);
  return createElement("div", null,
    createElement(PropertyLocationFields, { value, onChange: setValue }),
    createElement("output", { "data-testid": "location" }, JSON.stringify(value)),
  );
}

const caba = [
  { id: "palermo", name: "PALERMO", provinceId: "caba", departmentId: "comuna-14" },
  { id: "belgrano", name: "BELGRANO", provinceId: "caba", departmentId: "comuna-13" },
  { id: "caballito", name: "CABALLITO", provinceId: "caba", departmentId: "comuna-6" },
  ...Array.from({ length: 45 }, (_, n) => ({
    id: `barrio-${n}`, name: `BARRIO ${String(n).padStart(2, "0")}`,
    provinceId: "caba", departmentId: "comuna-1",
  })),
];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  vi.mocked(getV2Countries).mockResolvedValue([{ id: "ar", name: "Argentina", iso2: "AR" }]);
  vi.mocked(getProvinces).mockResolvedValue([
    { id: "caba", name: "Capital Federal", isoCode: "AR-C" },
    { id: "ba", name: "Buenos Aires", isoCode: "AR-B" },
  ] as Awaited<ReturnType<typeof getProvinces>>);
  vi.mocked(getV2CabaNeighborhoods).mockResolvedValue(caba as Awaited<ReturnType<typeof getV2CabaNeighborhoods>>);
  vi.mocked(getV2Departments).mockResolvedValue([
    { id: "lanus", name: "Lanús", provinceId: "ba", kind: "PARTIDO" },
    { id: "tigre", name: "Tigre", provinceId: "ba", kind: "PARTIDO" },
  ]);
  vi.mocked(getV2Localities).mockResolvedValue([]);
  vi.mocked(getV2SubNeighborhoods).mockResolvedValue([]);
  vi.mocked(getV2SubNeighborhood).mockResolvedValue({ id: "sector", neighborhoodId: "zona", name: "Sector 1" });
  vi.mocked(getV2Neighborhoods).mockImplementation(async (id) =>
    id === "palermo" ? Array.from({ length: 6 }, (_, n) => ({ id: `p${n}`, localityId: id, name: `Zona Palermo ${n}`, slug: `p${n}` }))
    : id === "belgrano" ? Array.from({ length: 4 }, (_, n) => ({ id: `b${n}`, localityId: id, name: `Zona Belgrano ${n}`, slug: `b${n}` })) : [],
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

function optionsFor(label: string) {
  const id = screen.getByRole("combobox", { name: label }).getAttribute("aria-controls");
  const list = document.getElementById(id ?? "");
  if (!list) throw new Error(`Missing list for ${label}`);
  return within(list);
}

async function choose(field: string, label: string) {
  await act(async () => fireEvent.click(optionsFor(field).getByRole("option", { name: label })));
}

describe("CABA location selector shared by Property and Development", () => {
  it("keeps non-CABA Barrio / Zona while disabling subbarrios and their requests", async () => {
    vi.mocked(getV2Localities).mockResolvedValue([{ id: "este", provinceId: "ba", departmentId: "lanus", name: "LANUS ESTE", slug: "este", postalCode: null }]);
    vi.mocked(getV2Neighborhoods).mockImplementation(async (id) => id === "este" ? [{ id: "zona", localityId: id, name: "Zona Este", slug: "zona" }] : []);
    vi.mocked(getV2SubNeighborhoods).mockRejectedValue(new Error("Unavailable"));
    await act(async () => root.render(createElement(Fixture)));
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Provincia" })));
    await choose("Provincia", "Buenos Aires");
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Partido" })));
    await waitFor(() => expect(optionsFor("Partido").getByRole("option", { name: "Lanús" })).toBeTruthy());
    await choose("Partido", "Lanús");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Localidad" })).not.toHaveProperty("disabled", true));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Barrio / Zona" })).toBeTruthy());
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Barrio / Zona" })));
    await choose("Barrio / Zona", "Zona Este");
    expect(JSON.parse(screen.getByTestId("location").textContent ?? "{}")).toMatchObject({ localityId: "este", neighborhoodId: "zona" });
    expect(screen.queryByRole("combobox", { name: "Subbarrio / zona" })).toBeNull();
    expect(screen.queryByText(/No pudimos cargar los subbarrios/)).toBeNull();
    expect(getV2SubNeighborhoods).not.toHaveBeenCalled();
  });
  it("keeps Partido and Localidad visible with a spinner while fetching each parent", async () => {
    let resolveDepartments: (value: Awaited<ReturnType<typeof getV2Departments>>) => void = () => {};
    let resolveLocalities: (value: Awaited<ReturnType<typeof getV2Localities>>) => void = () => {};
    vi.mocked(getV2Departments).mockReturnValueOnce(new Promise((resolve) => { resolveDepartments = resolve; }));
    vi.mocked(getV2Localities).mockReturnValueOnce(new Promise((resolve) => { resolveLocalities = resolve; }));
    await act(async () => root.render(createElement(Fixture)));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Provincia" })).toBeTruthy());
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Provincia" })));
    await waitFor(() => expect(optionsFor("Provincia").getByRole("option", { name: "Buenos Aires" })).toBeTruthy());
    await choose("Provincia", "Buenos Aires");
    const partido = screen.getByRole("combobox", { name: "Partido" });
    expect((partido as HTMLInputElement).disabled).toBe(true);
    expect((partido as HTMLInputElement).placeholder).toBe("Seleccionar partido");
    expect(partido.parentElement?.querySelector('[role="status"]')).toBeTruthy();
    await act(async () => resolveDepartments([
      { id: "lanus", name: "Lanús", provinceId: "ba", kind: "PARTIDO" },
      { id: "tigre", name: "Tigre", provinceId: "ba", kind: "PARTIDO" },
    ]));
    const partidoReady = await screen.findByRole("combobox", { name: "Partido" });
    expect((partidoReady as HTMLInputElement).disabled).toBe(false);
    await act(async () => fireEvent.focusIn(partidoReady));
    await waitFor(() => expect(optionsFor("Partido").getAllByRole("option")).toHaveLength(2));
    await act(async () => fireEvent.change(partidoReady, { target: { value: "lanus" } }));
    await waitFor(() => expect(optionsFor("Partido").getAllByRole("option")).toHaveLength(1));
    await choose("Partido", "Lanús");
    const localidad = screen.getByRole("combobox", { name: "Localidad" }) as HTMLInputElement;
    expect(localidad.disabled).toBe(true);
    expect(localidad.placeholder).toBe("Seleccionar localidad");
    expect(localidad.parentElement?.querySelector('[role="status"]')).toBeTruthy();
    await act(async () => resolveLocalities([
      { id: "este", provinceId: "ba", departmentId: "lanus", name: "LANUS ESTE", slug: "este", postalCode: null },
      { id: "oeste", provinceId: "ba", departmentId: "lanus", name: "LANUS OESTE", slug: "oeste", postalCode: null },
    ]));
    await waitFor(() => expect(localidad.disabled).toBe(false));
    await act(async () => fireEvent.focusIn(localidad));
    await waitFor(() => expect(optionsFor("Localidad").getAllByRole("option")).toHaveLength(2));
    expect(getV2Localities).toHaveBeenCalledTimes(1);
  });
  it("shows 48 official CABA neighborhoods, derives parents and skips commercial-zone requests", async () => {
    vi.mocked(getV2Neighborhoods).mockRejectedValue(new Error("Unavailable"));
    await act(async () => root.render(createElement(Fixture)));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Barrio" })).not.toHaveProperty("disabled", true));
    expect(screen.queryByRole("combobox", { name: "Comuna" })).toBeNull();
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Barrio" })));
    await waitFor(() => expect(optionsFor("Barrio").getAllByRole("option")).toHaveLength(48));
    expect(optionsFor("Barrio").getAllByRole("option")[0]?.textContent).toContain("Barrio 00");
    await choose("Barrio", "Palermo");
    expect(screen.queryByRole("combobox", { name: "Subbarrio / zona" })).toBeNull();
    expect(JSON.parse(screen.getByTestId("location").textContent ?? "{}")).toMatchObject({ localityId: "palermo", departmentId: "comuna-14" });
    expect(getV2Neighborhoods).not.toHaveBeenCalled();
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Barrio" })));
    await waitFor(() => expect(optionsFor("Barrio").getAllByRole("option")).toHaveLength(48));
    await choose("Barrio", "Belgrano");
    expect(getV2Neighborhoods).not.toHaveBeenCalled();
    expect(JSON.parse(screen.getByTestId("location").textContent ?? "{}")).toMatchObject({ localityId: "belgrano", departmentId: "comuna-13" });
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Barrio" })));
    await waitFor(() => expect(optionsFor("Barrio").getAllByRole("option")).toHaveLength(48));
    await choose("Barrio", "Caballito");
    expect(screen.queryByRole("combobox", { name: "Subbarrio / zona" })).toBeNull();
    expect(JSON.parse(screen.getByTestId("location").textContent ?? "{}")).toMatchObject({ localityId: "caballito", departmentId: "comuna-6" });
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Provincia" })));
    await waitFor(() => expect(optionsFor("Provincia").getByRole("option", { name: "Buenos Aires" })).toBeTruthy());
    await choose("Provincia", "Buenos Aires");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Partido" })).toBeTruthy());
    expect(screen.queryByRole("combobox", { name: "Barrio" })).toBeNull();
    expect(JSON.parse(screen.getByTestId("location").textContent ?? "{}")).toMatchObject({ provinceId: "ba", departmentId: "", localityId: "" });
  });
  it("preserves hidden historical CABA links until changing the official neighborhood", async () => {
    await act(async () => root.render(createElement(Fixture, {
      initialValue: { ...initial, departmentId: "comuna-14", localityId: "palermo", localityName: "PALERMO", neighborhoodId: "zona", neighborhoodName: "Zona Palermo", subNeighborhoodId: "sector", subNeighborhoodName: "Sector 1" },
    })));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Barrio" })).not.toHaveProperty("disabled", true));
    expect(JSON.parse(screen.getByTestId("location").textContent ?? "{}")).toMatchObject({ localityId: "palermo", neighborhoodId: "zona", subNeighborhoodId: "sector" });
    expect(screen.queryByRole("combobox", { name: "Subbarrio / zona" })).toBeNull();
    expect(getV2Neighborhoods).not.toHaveBeenCalled();
    expect(getV2SubNeighborhoods).not.toHaveBeenCalled();
    expect(getV2SubNeighborhood).not.toHaveBeenCalled();
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Barrio" })));
    await choose("Barrio", "Palermo");
    expect(JSON.parse(screen.getByTestId("location").textContent ?? "{}")).toMatchObject({ localityId: "palermo", neighborhoodId: "zona", subNeighborhoodId: "sector" });
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox", { name: "Barrio" })));
    await choose("Barrio", "Belgrano");
    expect(JSON.parse(screen.getByTestId("location").textContent ?? "{}")).toMatchObject({ localityId: "belgrano", departmentId: "comuna-13", neighborhoodId: "", subNeighborhoodId: "" });
  });
  it("preserves a historical V1 location without assigning a commune", async () => {
    vi.mocked(getV2Locality).mockRejectedValue(new Error("Not selectable"));
    await act(async () => root.render(createElement(PropertyLocationFields, {
      value: { ...initial, localityId: "legacy-id", localityName: "Palermo histórico" },
      onChange: vi.fn(), historical: true,
    })));
    await waitFor(() => expect(screen.getByText("Ubicación histórica")).toBeTruthy());
    expect(screen.queryByRole("combobox", { name: "Barrio" })).toBeNull();
    expect(getV2CabaNeighborhoods).not.toHaveBeenCalled();
  });
});
