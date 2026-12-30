// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DevelopmentPublicationControl } from "@/components/development/development-publication-control";
import type { AdminDevelopment } from "@/lib/api/types/development";

const state = vi.hoisted(() => ({ decide: vi.fn(), read: vi.fn(), refresh: vi.fn(), cover: false, enabled: false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: state.refresh }) }));
vi.mock("@/lib/api/development-actions", () => ({ decideDevelopmentPublicationAction: state.decide, readDevelopmentPublicationAction: state.read }));

let root: Root;
let host: HTMLDivElement;
const development = {
  id: "dev-1", isActive: true, title: "Proyecto", shortDescription: "Resumen",
  description: "Descripción", publicationEnabled: false,
} as AdminDevelopment;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  state.enabled = false;
  state.read.mockImplementation(async () => ({ ok: true, development: { ...development, publicationEnabled: state.enabled }, hasCoverImage: state.cover }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function render(developmentValue: AdminDevelopment, hasCoverImage: boolean, canEdit = true) {
  state.cover = hasCoverImage;
  await act(async () => root.render(createElement(DevelopmentPublicationControl, {
    development: developmentValue, hasCoverImage, canEdit,
  })));
}

async function click(label: string) {
  const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === label);
  expect(button).toBeDefined();
  await act(async () => button!.click());
}

describe("development explicit web publication", () => {
  it("does not publish when a cover is added; confirms the decision and can withdraw it", async () => {
    state.decide.mockImplementation(async (_id: string, enabled: boolean) => { state.enabled = enabled; return { ok: true }; });
    await render(development, false);
    await render(development, true);
    expect(state.decide).not.toHaveBeenCalled();
    expect(host.textContent).toContain("No publicada");

    await click("Publicar en web");
    await click("Publicar");
    expect(state.decide).toHaveBeenCalledWith("dev-1", true);
    expect(host.textContent).toContain("Visible en web");

    await click("Retirar de web");
    await click("Retirar");
    expect(state.decide).toHaveBeenLastCalledWith("dev-1", false);
    expect(host.textContent).toContain("No publicada");
    expect(state.refresh).toHaveBeenCalledTimes(2);
  });

  it("blocks incomplete publication and hides the action without update permission", async () => {
    await render(development, false);
    await click("Publicar en web");
    expect(document.querySelector("[role='alert']")?.textContent).toContain("portada");
    const confirm = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Publicar");
    expect(confirm?.disabled).toBe(true);
    expect(state.decide).not.toHaveBeenCalled();
    await render(development, false, false);
    expect(host.textContent).not.toContain("Publicar en web");
  });
});
