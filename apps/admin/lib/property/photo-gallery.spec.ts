// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoGallery, type GalleryImage } from "@/components/media/photo-gallery";

const mocks = vi.hoisted(() => ({ refresh: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@repo/ui/toast", () => ({ useToast: () => ({ toast: { success: mocks.success, error: mocks.error } }) }));

const images: GalleryImage[] = [
  { id: "a", storageKey: "a", url: "https://cdn.test/a", altText: "Frente", sortOrder: 0, isCover: true, createdAt: "2026-01-01" },
  { id: "b", storageKey: "b", url: "https://cdn.test/b", altText: null, sortOrder: 1, isCover: false, createdAt: "2026-01-02" },
  { id: "c", storageKey: "c", url: "https://cdn.test/c", altText: null, sortOrder: 2, isCover: false, createdAt: "2026-01-03" },
];
let persisted: GalleryImage[];
const reorder = vi.fn(async (items: { id: string; sortOrder: number }[]) => {
  persisted = items.map(({ id, sortOrder }) => ({ ...persisted.find((image) => image.id === id)!, sortOrder, isCover: sortOrder === 0 }));
  return { ok: true as const, images: persisted };
});
const remove = vi.fn(async (ids: string[]) => { void ids; return { ok: true as const }; });
let root: Root;
const render = async (items: GalleryImage[] = persisted) => {
  await act(async () => root.render(createElement(PhotoGallery, { images: items, onEdit: vi.fn(), reorder, remove })));
};
const order = () => [...screen.getAllByRole("button", { name: /Ampliar fotografía/ })].map((button) =>
  button.querySelector("img")?.getAttribute("src")?.split("/").at(-1));
const transfer = () => {
  const values = new Map<string, string>();
  return {
    effectAllowed: "none", dropEffect: "none",
    setData: (type: string, value: string) => { values.set(type, value); },
    getData: (type: string) => values.get(type) ?? "",
  };
};
const drag = async (from: number, to: number) => {
  const dataTransfer = transfer();
  await act(async () => fireEvent.dragStart(screen.getByRole("button", { name: `Arrastrar fotografía ${from} para reordenar` }), { dataTransfer }));
  const target = screen.getByRole("button", { name: `Ampliar fotografía ${to}` }).parentElement!;
  await act(async () => fireEvent.dragOver(target, { dataTransfer }));
  expect(target.getAttribute("data-drop-target")).toBe("true");
  await act(async () => fireEvent.drop(target, { dataTransfer }));
  expect(target.getAttribute("data-drop-target")).not.toBe("true");
};

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  persisted = images.map((image) => ({ ...image }));
  reorder.mockClear(); remove.mockClear(); mocks.refresh.mockClear(); mocks.error.mockClear(); mocks.success.mockClear();
  window.localStorage.clear();
  const element = document.createElement("div"); document.body.append(element); root = createRoot(element);
  await render();
});
afterEach(async () => { await act(async () => root.unmount()); document.body.replaceChildren(); vi.unstubAllGlobals(); });

describe("property/development photo gallery ordering", () => {
  it("keeps previews and views available without exposing mutations to a read-only user", async () => {
    await act(async () => root.render(createElement(PhotoGallery, {
      images: persisted, onEdit: vi.fn(), reorder, remove, canManage: false,
    })));
    expect(screen.getByRole("button", { name: "Ampliar fotografía 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lista" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Bajar fotografía 1" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Eliminar" })).toBeNull();
    expect(reorder).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
  it("uses the committed API order and cover after consecutive chevrons and a reload", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Bajar fotografía 1" })));
    expect(persisted.map((image) => [image.id, image.isCover])).toEqual([["b", true], ["a", false], ["c", false]]);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Bajar fotografía 1" })));
    expect(persisted.map((image) => [image.id, image.isCover])).toEqual([["a", true], ["b", false], ["c", false]]);
    expect(reorder).toHaveBeenCalledTimes(2);
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(screen.queryByText(/portada registrada no coincide/)).toBeNull();
    await render([...persisted]);
    expect(order()).toEqual(["a", "b", "c"]);
    expect(screen.getByRole("status").textContent).toContain("guardados");
  });

  it.each(["Galería", "Lista"])("drags with the visible handle in %s and uses the same persistence as chevrons", async (view) => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: view })));
    await drag(3, 1);
    expect(reorder).toHaveBeenCalledWith([{ id: "c", sortOrder: 0 }, { id: "a", sortOrder: 1 }, { id: "b", sortOrder: 2 }]);
    expect(order()).toEqual(["c", "a", "b"]);
    expect(screen.getByRole("button", { name: "Subir fotografía 1" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Ampliar fotografía 1" }).parentElement?.getAttribute("data-cover")).toBe("true");
    await render([...persisted]);
    expect(order()).toEqual(["c", "a", "b"]);
  });

  it("does not display a false historical warning while the optimistic cover is saving", async () => {
    let finish!: (result: { ok: true; images: GalleryImage[] }) => void;
    reorder.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: "Usar como portada" })[0]!));
    expect(order()[0]).toBe("b");
    expect(screen.getByRole("button", { name: "Ampliar fotografía 1" }).parentElement?.getAttribute("data-cover")).toBe("true");
    expect(screen.queryByText(/portada registrada no coincide/)).toBeNull();
    await act(async () => finish({ ok: true, images: [
      { ...images[1]!, sortOrder: 0, isCover: true },
      { ...images[0]!, sortOrder: 1, isCover: false }, images[2]!,
    ] }));
    expect(screen.queryByText(/portada registrada no coincide/)).toBeNull();
  });

  it("shows only confirmed historical mismatch, allows closing it and reevaluates on the next change", async () => {
    const legacy = [{ ...images[0]!, isCover: false }, { ...images[1]!, isCover: true }, images[2]!];
    persisted = legacy;
    await render([...legacy]);
    expect(screen.getByRole("alert").textContent).toContain("portada registrada");
    expect(reorder).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cerrar advertencia de portada" })));
    expect(screen.queryByRole("alert")).toBeNull();
    reorder.mockImplementationOnce(async () => ({ ok: true, images: legacy }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Bajar fotografía 1" })));
    expect(screen.getByRole("alert").textContent).toContain("portada registrada");
  });

  it("retains bulk deletion and the remembered view", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Lista" })));
    expect(window.localStorage.getItem("valorar:photo-gallery-view")).toBe("list");
    expect(screen.getAllByText("Nombre de archivo no disponible")).toHaveLength(2);
    await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "Seleccionar fotografía 1" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Eliminar seleccionadas" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Eliminar" })));
    expect(remove).toHaveBeenCalledWith(["a"]);
    expect(mocks.refresh).toHaveBeenCalled();
  });
});
