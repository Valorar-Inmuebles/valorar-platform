// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { fireEvent } from "@testing-library/dom";
import { afterEach, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "./toast";

function Trigger() {
  const { toast } = useToast();
  return <button onClick={() => toast.success("Guardado")}>Mostrar aviso</button>;
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("cancels outstanding toast dismissals when its provider unmounts", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<ToastProvider><Trigger /></ToastProvider>));
  await act(async () => fireEvent.click(host.querySelector("button")!));
  expect(document.body.textContent).toContain("Guardado");
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  await act(async () => root.unmount());
  expect(vi.getTimerCount()).toBe(0);
  await act(async () => vi.advanceTimersByTime(5000));
});
