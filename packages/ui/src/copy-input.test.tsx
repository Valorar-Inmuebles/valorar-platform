// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CopyInput } from "./copy-input";

let host: HTMLDivElement;
let root: Root;
let originalClipboard: PropertyDescriptor | undefined;
const writeText = vi.fn(async (value: string) => { void value; });
const submit = vi.fn((event: Event) => event.preventDefault());

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  writeText.mockClear(); submit.mockClear();
  originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
  vi.unstubAllGlobals();
});

async function render(label: string, value: string) {
  await act(async () => root.render(createElement("form", { onSubmit: submit },
    createElement(CopyInput, { value, copyLabel: label, readOnly: true }))));
}

describe("shared copy input", () => {
  it.each([["Copiar slug", "casa-en-venta"], ["Copiar código interno", "INT-42"]])
  ("copies %s by click and keyboard without submitting the form", async (label, value) => {
    await render(label, value);
    const button = screen.getByRole("button", { name: label });
    expect(button.getAttribute("type")).toBe("button");
    expect(button.querySelector("svg")?.getAttribute("class")).toContain("size-4");
    expect(button.getAttribute("class")).toContain("size-8");
    await act(async () => fireEvent.click(button));
    expect(writeText).toHaveBeenCalledWith(value);
    expect(screen.getByRole("status").textContent).toContain("Copiado al portapapeles");
    button.focus();
    expect(document.activeElement).toBe(button);
    await act(async () => { await userEvent.keyboard("{Enter}"); });
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(submit).not.toHaveBeenCalled();
  });

  it("disables the copy action for empty values and never writes or submits", async () => {
    await render("Copiar código interno", "");
    const button = screen.getByRole("button", { name: "Copiar código interno" });
    expect(button).toHaveProperty("disabled", true);
    await act(async () => fireEvent.click(button));
    expect(writeText).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });
});
