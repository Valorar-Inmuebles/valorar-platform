// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DevelopmentImageManager } from "@/components/development/development-image-manager";
import type { AdminDevelopmentImage } from "@/lib/api/types/development-image";

const state = vi.hoisted(() => ({ register: undefined as undefined | ((file: File, signed: { storageKey: string; publicUrl: string }, sortOrder: number) => Promise<void>), refresh: vi.fn(), create: vi.fn(), gallery: vi.fn(), busy: undefined as undefined | ((busy: boolean) => void) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: state.refresh }) }));
vi.mock("@/lib/api/development-image-actions", () => ({ createDevelopmentImageAction: state.create }));
vi.mock("@/components/media/photo-upload-queue", () => ({ PhotoUploadQueue: ({ register, onBusyChange }: { register: typeof state.register; onBusyChange: typeof state.busy }) => { state.register = register; state.busy = onBusyChange; return null; } }));
vi.mock("@/components/media/photo-gallery", () => ({ PhotoGallery: ({ images, managementBlocked }: { images: AdminDevelopmentImage[]; managementBlocked: boolean }) => { state.gallery(images, managementBlocked); return createElement("p", null, `${images.length} imágenes`); } }));

let root: Root;
let host: HTMLDivElement;
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(createElement(DevelopmentImageManager, { developmentId: "dev-1", developmentIsActive: true, images: [] })));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("development gallery after upload", () => {
  it("uses confirmed image immediately, survives a stale server snapshot and blocks management during transfer", async () => {
    const image = { id: "image-1", tenantId: "tenant-1", developmentId: "dev-1", storageKey: "a.png", url: "https://cdn.test/a.png", sortOrder: 0, isCover: true } as AdminDevelopmentImage;
    state.create.mockResolvedValue({ ok: true, image });
    await act(async () => { await state.register!(new File(["a"], "a.png", { type: "image/png" }), { storageKey: "a.png", publicUrl: image.url! }, 0); });
    expect(state.gallery.mock.lastCall?.[0]).toEqual([image]);
    await act(async () => root.render(createElement(DevelopmentImageManager, { developmentId: "dev-1", developmentIsActive: true, images: [] })));
    expect(state.gallery.mock.lastCall?.[0]).toEqual([image]);
    await act(async () => state.busy!(true));
    expect(state.gallery.mock.lastCall?.[1]).toBe(true);
  });
});
