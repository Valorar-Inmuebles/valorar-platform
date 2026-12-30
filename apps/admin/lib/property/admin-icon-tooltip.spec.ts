// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DropdownMenu } from "@repo/ui/dropdown-menu";
import { SystemIcon } from "@repo/icons";
import { AdminIconButton } from "@/components/shared/admin-icon-button";

let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("keeps the icon-only dropdown trigger accessible and opens its menu after the tooltip", async () => {
  const select = vi.fn();
  await act(async () => root.render(createElement(DropdownMenu, {
    asChild: true,
    ariaLabel: "Más opciones de Venta",
    trigger: createElement(AdminIconButton, { label: "Más opciones de Venta", icon: createElement(SystemIcon, { name: "ellipsis", className: "size-4" }) }),
    items: [{ id: "publish", label: "Publicar", onSelect: select }],
  })));
  const trigger = screen.getByRole("button", { name: "Más opciones de Venta" });
  expect(trigger.hasAttribute("title")).toBe(false);
  await act(async () => fireEvent.focusIn(trigger));
  expect(screen.getByRole("tooltip").textContent).toBe("Más opciones de Venta");
  await act(async () => fireEvent.click(trigger));
  expect(screen.queryByRole("tooltip")).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("menuitem", { name: "Publicar" })));
  expect(select).toHaveBeenCalledTimes(1);
});
