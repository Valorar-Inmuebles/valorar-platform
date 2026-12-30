// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyImageManager } from "@/components/property/property-image-manager";
import type { AdminPropertyImage } from "@/lib/api/types/property-image";

const actions = vi.hoisted(() => ({ upload: vi.fn(), create: vi.fn(), reorder: vi.fn(), remove: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api/property-image-actions", () => ({
  getPropertyImageUploadUrlAction: actions.upload, createPropertyImageAction: actions.create,
  reorderPropertyImagesAction: actions.reorder, deletePropertyImagesAction: actions.remove,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: actions.refresh }) }));
vi.mock("@repo/ui/toast", () => ({ useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }) }));

class UploadRequest {
  static requests: UploadRequest[] = [];
  status = 200;
  upload = { onprogress: (event: { loaded: number; total: number; lengthComputable: boolean }) => { void event; } };
  onload = () => {};
  onerror = () => {};
  onabort = () => {};
  constructor() { UploadRequest.requests.push(this); }
  open() {}
  setRequestHeader() {}
  send() {}
  abort() { this.onabort(); }
  succeed() { this.onload(); }
}

let root: Root;
let host: HTMLDivElement;
let persisted: AdminPropertyImage[];
let originalCreateObjectURL: typeof URL.createObjectURL;
let originalRevokeObjectURL: typeof URL.revokeObjectURL;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("XMLHttpRequest", UploadRequest);
  UploadRequest.requests = [];
  originalCreateObjectURL = URL.createObjectURL;
  originalRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal("crypto", { randomUUID: vi.fn(() => `upload-${UploadRequest.requests.length}-${Math.random()}`) });
  vi.clearAllMocks();
  persisted = [];
  actions.upload.mockImplementation(async (_id: string, { filename }: { filename: string }) => ({ ok: true,
    data: { uploadUrl: `https://storage.test/${filename}`, storageKey: filename, publicUrl: `https://cdn.test/${filename}` },
  }));
  actions.create.mockImplementation(async (_id: string, payload: { storageKey: string; url: string; sortOrder: number }) => {
    const existing = persisted.find(image => image.storageKey === payload.storageKey);
    if (existing) return { ok: true, id: existing.id, image: existing };
    const image = {
      id: `image-${persisted.length + 1}`, tenantId: "tenant-1", propertyId: "property-1", storageKey: payload.storageKey,
      url: payload.url, altText: null, isCover: persisted.length === 0, sortOrder: payload.sortOrder,
      createdAt: "2026-12-28T00:00:00.000Z", updatedAt: "2026-12-28T00:00:00.000Z", mimeType: "image/png", fileSize: 1,
    } as AdminPropertyImage;
    persisted.push(image);
    return { ok: true, id: image.id, image };
  });
  actions.reorder.mockImplementation(async (_id: string, items: Array<{ id: string; sortOrder: number }>) => {
    persisted = items.map(({ id, sortOrder }) => ({ ...persisted.find(image => image.id === id)!, sortOrder, isCover: sortOrder === 0 }));
    return { ok: true, images: persisted };
  });
  actions.remove.mockImplementation(async (_id: string, ids: string[]) => {
    persisted = persisted.filter(image => !ids.includes(image.id));
    return { ok: true };
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(createElement(PropertyImageManager, { propertyId: "property-1", propertyIsActive: true, canEdit: true, images: [] })));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  vi.unstubAllGlobals();
});

describe("property gallery after first upload", () => {
  it("uses confirmed image IDs locally, blocks conflicting actions during transfers and manages order without leaving the page", async () => {
    await act(async () => fireEvent.change(screen.getByLabelText("Seleccionar fotografías"), { target: { files: [
      new File(["a"], "a.png", { type: "image/png" }), new File(["b"], "b.png", { type: "image/png" }),
    ] } }));
    expect(UploadRequest.requests).toHaveLength(2);
    await act(async () => UploadRequest.requests[0]!.succeed());
    await waitFor(() => expect(screen.getByRole("button", { name: "Ampliar fotografía 1" })).toBeTruthy());
    expect(screen.getByText(/Hay fotografías pendientes de registro/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Arrastrar fotografía 1 para reordenar" })).toHaveProperty("disabled", true);
    expect(actions.reorder).not.toHaveBeenCalled();
    await act(async () => UploadRequest.requests[1]!.succeed());
    await waitFor(() => expect(screen.getByRole("button", { name: "Ampliar fotografía 2" })).toBeTruthy());
    await waitFor(() => expect(screen.queryByText(/Hay fotografías pendientes de registro/)).toBeNull());
    expect(actions.refresh).toHaveBeenCalledTimes(2);
    expect(actions.create.mock.calls.map(([, payload]) => payload.storageKey)).toEqual(["a.png", "b.png"]);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Lista" })));
    expect(screen.getByRole("button", { name: "Bajar fotografía 1" })).toHaveProperty("disabled", false);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Bajar fotografía 1" })));
    expect(actions.reorder).toHaveBeenCalledWith("property-1", [
      { id: "image-2", sortOrder: 0 }, { id: "image-1", sortOrder: 1 },
    ]);
    expect(persisted[0]?.id).toBe("image-2");
    expect(persisted[0]?.isCover).toBe(true);
    // A previously started router.refresh can still deliver the initial empty
    // server snapshot; it must not erase confirmed uploads or their order.
    await act(async () => root.render(createElement(PropertyImageManager, {
      propertyId: "property-1", propertyIsActive: true, canEdit: true, images: [],
    })));
    expect(screen.getByRole("button", { name: "Ampliar fotografía 1" }).querySelector("img")?.getAttribute("src")).toContain("b.png");
    await act(async () => root.unmount());
    root = createRoot(host);
    await act(async () => root.render(createElement(PropertyImageManager, {
      propertyId: "property-1", propertyIsActive: true, canEdit: true, images: [...persisted],
    })));
    expect(screen.getByRole("button", { name: "Ampliar fotografía 1" }).querySelector("img")?.getAttribute("src")).toContain("b.png");
    expect(screen.getByRole("button", { name: "Ampliar fotografía 1" }).parentElement?.getAttribute("data-cover")).toBe("true");
    expect(screen.getByRole("button", { name: "Seleccionar fotografías" })).toBeTruthy();
  });
});
