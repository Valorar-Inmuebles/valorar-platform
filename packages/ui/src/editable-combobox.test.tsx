// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EditableCombobox, type EditableComboboxOption } from "./editable-combobox";

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const options = [
  { value: "west", label: "Lanús Oeste" },
  { value: "east", label: "Lanús Este" },
];

function Fixture({ loadOptions = async () => options }: {
  loadOptions?: (query: string, signal: AbortSignal) => Promise<EditableComboboxOption[]>;
}) {
  const [value, setValue] = useState<EditableComboboxOption | null>(null);
  return (
    <>
      <EditableCombobox label="Localidad" placeholder="Seleccionar localidad" value={value} onChange={setValue} loadOptions={loadOptions} required />
      <output data-testid="selected">{value?.value ?? "empty"}</output>
      <button type="button">Fuera</button>
    </>
  );
}

describe("editable combobox", () => {
  it("formats only the visible label and returns the original catalog option", async () => {
    const onChange = vi.fn();
    const loadOptions = vi.fn(async () => [{ value: "official-id", label: "PALERMO" }]);
    await act(async () => root.render(
      <EditableCombobox label="Barrio" placeholder="Seleccionar barrio" value={null} onChange={onChange} loadOptions={loadOptions} formatLabel={(label) => label === "PALERMO" ? "Palermo" : label} />,
    ));
    await act(async () => fireEvent.focusIn(screen.getByRole("combobox")));
    await waitFor(() => expect(screen.getByRole("option").textContent).toBe("Palermo"));
    await act(async () => fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" }));
    expect(onChange).toHaveBeenCalledWith({ value: "official-id", label: "PALERMO" });
  });

  it("opens with options without typing, selects by keyboard, and restores an unconfirmed search", async () => {
    const loadOptions = vi.fn(async (query: string) =>
      options.filter((option) => !query || option.label.toLowerCase().includes(query.toLowerCase())),
    );
    await act(async () => root.render(<Fixture loadOptions={loadOptions} />));
    const input = screen.getByRole("combobox") as HTMLInputElement;
    await act(async () => fireEvent.focusIn(input));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
    expect(loadOptions).toHaveBeenCalledWith("", expect.any(AbortSignal));
    expect(screen.getAllByRole("option")[0]?.textContent).toContain("Lanús Este");
    await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
    expect(screen.getByTestId("selected").textContent).toBe("east");
    await act(async () => fireEvent.change(input, { target: { value: "desconocida" } }));
    expect(screen.getByTestId("selected").textContent).toBe("east");
    await act(async () => fireEvent.keyDown(input, { key: "Escape" }));
    expect(input.value).toBe("Lanús Este");
    expect(screen.queryByRole("listbox")).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Abrir opciones de localidad" })));
    await waitFor(() => expect(screen.getByRole("listbox")).toBeTruthy());
    expect(loadOptions).toHaveBeenCalledTimes(2);
    expect(loadOptions).toHaveBeenCalledWith("desconocida", expect.any(AbortSignal));
    await act(async () => userEvent.click(screen.getByRole("button", { name: "Fuera" })));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(input.value).toBe("Lanús Este");
  });

  it("discards results from a previous query and clears only on explicit request", async () => {
    let resolveOld: (result: EditableComboboxOption[]) => void = () => {};
    const loadOptions = vi.fn((query: string) =>
      query === "viejo"
        ? new Promise<EditableComboboxOption[]>((resolve) => { resolveOld = resolve; })
        : Promise.resolve(options),
    );
    await act(async () => root.render(<Fixture loadOptions={loadOptions} />));
    const input = screen.getByRole("combobox") as HTMLInputElement;
    await act(async () => fireEvent.focusIn(input));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
    await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
    await act(async () => fireEvent.change(input, { target: { value: "viejo" } }));
    await waitFor(() => expect(loadOptions).toHaveBeenCalledWith("viejo", expect.any(AbortSignal)));
    await act(async () => fireEvent.change(input, { target: { value: "nuevo" } }));
    await act(async () => resolveOld([{ value: "stale", label: "Resultado viejo" }]));
    await waitFor(() => expect(loadOptions).toHaveBeenCalledWith("nuevo", expect.any(AbortSignal)));
    expect(screen.queryByText("Resultado viejo")).toBeNull();
    await act(async () => userEvent.click(screen.getByRole("button", { name: "Limpiar localidad" })));
    expect(screen.getByTestId("selected").textContent).toBe("empty");
  });

  it("keeps a dependent input in place with a right-side spinner until its parent resolves", async () => {
    const loadOptions = vi.fn(async () => options);
    const render = async (loading: boolean) => act(async () => root.render(
      <EditableCombobox label="Partido" placeholder="Seleccionar partido" value={null}
        onChange={vi.fn()} loadOptions={loadOptions} disabled={loading} loading={loading} />,
    ));
    await render(true);
    const input = screen.getByRole("combobox") as HTMLInputElement;
    expect(input.placeholder).toBe("Seleccionar partido");
    expect(input.className).toContain("h-8 w-full");
    expect(input.disabled).toBe(true);
    expect(input.getAttribute("autocomplete")).toBe("new-password");
    expect(input.name).toMatch(/^geo-combobox-/);
    expect(screen.getByRole("status", { name: "Cargando opciones" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Abrir opciones de partido" }) as HTMLButtonElement).disabled).toBe(true);
    await render(false);
    expect(screen.queryByRole("status", { name: "Cargando opciones" })).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir opciones de partido" })).toBeTruthy();
    await act(async () => fireEvent.focusIn(input));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
    expect(loadOptions).toHaveBeenCalledTimes(1);
  });
});
