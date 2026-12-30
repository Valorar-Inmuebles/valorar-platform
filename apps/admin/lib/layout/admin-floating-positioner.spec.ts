// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { AdminFloatingPositioner } from "@/components/layout/admin-floating-positioner";

describe("Admin V2 floating panel ownership", () => {
  it("positions Admin-local options without changing shared portaled listboxes", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const host = document.createElement("div");
    const trigger = document.createElement("input");
    const local = document.createElement("div");
    local.className = "admin-v2-options";
    host.append(trigger, local);
    document.body.append(host);
    const sharedTrigger = document.createElement("input");
    sharedTrigger.setAttribute("aria-controls", "shared-options");
    const shared = document.createElement("div");
    shared.id = "shared-options";
    shared.setAttribute("role", "listbox");
    shared.style.top = "72px";
    document.body.append(sharedTrigger, shared);
    const rootElement = document.createElement("div");
    document.body.append(rootElement);
    const root = createRoot(rootElement);
    try {
      await act(async () => root.render(createElement(AdminFloatingPositioner)));
      expect(local.style.top).not.toBe("");
      expect(shared.style.top).toBe("72px");
    } finally {
      await act(async () => root.unmount());
      host.remove();
      rootElement.remove();
      sharedTrigger.remove();
      shared.remove();
      vi.unstubAllGlobals();
    }
  });
});
