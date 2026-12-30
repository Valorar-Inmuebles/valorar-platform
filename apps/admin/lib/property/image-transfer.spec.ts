// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoUploadQueue } from "@/components/media/photo-upload-queue";

class UploadRequest {
  static requests: UploadRequest[] = [];
  status = 200;
  upload = { onprogress: (event: { loaded: number; total: number; lengthComputable: boolean }) => { void event; } };
  onload = () => {};
  onerror = () => {};
  onabort = () => {};
  file?: File;
  constructor() { UploadRequest.requests.push(this); }
  open() {}
  setRequestHeader() {}
  send(file: File) { this.file = file; }
  abort() { this.onabort(); }
  progress(loaded: number) { this.upload.onprogress({ loaded, total: this.file!.size, lengthComputable: true }); }
  succeed() { this.onload(); }
  fail() { this.onerror(); }
}

let root: Root;
let host: HTMLDivElement;
const request = vi.fn(async (file: File) => ({ uploadUrl: `https://storage.test/${file.name}`, storageKey: file.name, publicUrl: `https://cdn.test/${file.name}` }));
const register = vi.fn(async (file: File, signed: unknown, order: number) => { void file; void signed; void order; });
const refresh = vi.fn();
const files = (...names: string[]) => names.map((name) => new File(["a".repeat(100)], name, { type: "image/png" }));

async function flush() { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); }
async function select(...names: string[]) {
  await act(async () => fireEvent.change(screen.getByLabelText("Seleccionar fotografías"), { target: { files: files(...names) } }));
  await flush();
}
async function complete(index: number) {
  await act(async () => { UploadRequest.requests[index]!.progress(100); UploadRequest.requests[index]!.succeed(); });
  await flush();
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("XMLHttpRequest", UploadRequest);
  vi.stubGlobal("crypto", { randomUUID: vi.fn(() => `task-${Math.random()}`) });
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:preview"), revokeObjectURL: vi.fn() }));
  UploadRequest.requests = [];
  request.mockClear(); register.mockClear(); refresh.mockClear();
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(createElement(PhotoUploadQueue, {
    initialCount: 0, initialSortOrder: -1, requestUploadUrl: request, register, onRegistered: refresh,
  })));
});
afterEach(async () => { await act(async () => root.unmount()); document.body.replaceChildren(); vi.unstubAllGlobals(); });

describe("shared photo upload queue", () => {
  it("limits transfers to three, accepts additions mid-flight and registers in selection order", async () => {
    await select("a.png", "b.png", "c.png", "d.png");
    expect(UploadRequest.requests.map((r) => r.file?.name)).toEqual(["a.png", "b.png", "c.png"]);
    await select("e.png");
    expect(screen.getByText("e.png")).toBeTruthy();
    await complete(2);
    expect(register).not.toHaveBeenCalled();
    await complete(0);
    expect(UploadRequest.requests[3]?.file?.name).toBe("d.png");
    await complete(1);
    await complete(3);
    await complete(4);
    expect(register.mock.calls.map(([file, , order]) => [file.name, order])).toEqual([
      ["a.png", 0], ["b.png", 1], ["c.png", 2], ["d.png", 3], ["e.png", 4],
    ]);
    expect(refresh).toHaveBeenCalledTimes(5);
    expect(screen.getByText(/5 de 5 fotografías registradas/)).toBeTruthy();
  });

  it("shows measured progress, retry on failed transfer and cancels pending or active requests", async () => {
    await select("a.png", "b.png", "c.png", "d.png");
    await act(async () => UploadRequest.requests[0]!.progress(40));
    const first = screen.getByText("a.png").closest("div.flex.items-center")!;
    expect(within(first as HTMLElement).getByText("Subiendo · 40%")).toBeTruthy();
    expect(within(first as HTMLElement).getByRole("progressbar")).toHaveProperty("value", 40);
    await act(async () => UploadRequest.requests[0]!.fail()); await flush();
    expect(register).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(within(first as HTMLElement).getByRole("button", { name: "Reintentar" })));
    await flush();
    expect(UploadRequest.requests).toHaveLength(4);
    const fourth = screen.getByText("d.png").closest("div.flex.items-center")!;
    await act(async () => fireEvent.click(within(fourth as HTMLElement).getByRole("button", { name: "Cancelar" })));
    await flush();
    expect(within(fourth as HTMLElement).getByText("Cancelada")).toBeTruthy();
    expect(UploadRequest.requests).toHaveLength(5);
    await complete(4);
    expect(register.mock.calls[0]?.[0].name).toBe("a.png");
  });

  it("recovers an uncertain registration by retrying the same key without another PUT", async () => {
    register.mockRejectedValueOnce(new Error("Network"));
    await select("a.png");
    await complete(0);
    expect(screen.getByRole("alert").textContent).toContain("Network");
    expect(refresh).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Reintentar" })));
    await flush();
    expect(UploadRequest.requests).toHaveLength(1);
    expect(register).toHaveBeenCalledTimes(2);
    expect(register.mock.calls[1]?.[1]).toEqual(register.mock.calls[0]?.[1]);
    expect(screen.getByText(/1 de 1 fotografías registradas/)).toBeTruthy();
  });

  it("cancels pending files without issuing signed URLs and rejects unsupported files", async () => {
    await select("a.png", "b.png", "c.png", "d.png");
    const fourth = screen.getByText("d.png").closest("div.flex.items-center")!;
    await act(async () => fireEvent.click(within(fourth as HTMLElement).getByRole("button", { name: "Cancelar" })));
    expect(request).toHaveBeenCalledTimes(3);
    await complete(0);
    expect(request).toHaveBeenCalledTimes(3);
    expect(within(fourth as HTMLElement).getByText("Cancelada")).toBeTruthy();
    await act(async () => fireEvent.change(screen.getByLabelText("Seleccionar fotografías"), {
      target: { files: [new File(["x"], "unsupported.txt", { type: "text/plain" })] },
    }));
    expect(screen.getByText(/Formato no soportado/)).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(3);
  });
});
