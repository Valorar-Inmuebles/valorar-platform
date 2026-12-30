// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import { ToastProvider } from "@repo/ui/toast";
import {
  PropertyDeletionPanel,
  DeletionOperationStatus,
} from "@/components/property/property-deletion-panel";
import { PropertyLifecycleActions } from "@/components/property/property-row-actions";
import { TenantDeletionConfiguration } from "@/components/platform/tenant-deletion-configuration";
import type {
  PropertyDeletionReview,
  PropertyDeletionOperationSummary,
} from "@repo/shared-types";
import {
  readDeletionReview,
  readDeletionConfiguration,
  updateDeletionConfiguration,
  requestPropertyDeletion,
  abortPropertyDeletion,
} from "@/lib/api/property-deletion-actions";
import {
  canConfirmDeletion,
  canRequestDeletion,
  deletionStage,
} from "./deletion-presentation";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

vi.mock("@/lib/api/property-deletion-actions", () => ({
  readDeletionReview: vi.fn(),
  readDeletionConfiguration: vi.fn(),
  updateDeletionConfiguration: vi.fn(),
  readDeletionOperation: vi.fn(),
  requestPropertyDeletion: vi.fn(),
  abortPropertyDeletion: vi.fn(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) =>
    createElement("a", { href }, children),
}));
const review: PropertyDeletionReview = {
  propertyId: "synthetic",
  eligible: true,
  capabilityEnabled: true,
  reasons: [],
  executionAvailable: false,
  executionBlock: "E3_NOT_READY",
  counts: {
    images: 2,
    listings: 1,
    prices: 1,
    retainedResources: 1,
    ownedResources: 1,
  },
  latestOperation: null,
};
const property = {
  id: "synthetic",
  title: "Casa de prueba",
  internalCode: "SYN-1",
  isActive: false,
};
const config = {
  tenantId: "tenant",
  capability: "property.permanent_delete" as const,
  enabled: false,
  version: 4,
};
let root: Root;
async function render(node: React.ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(createElement(ToastProvider, null, node)));
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(readDeletionReview).mockResolvedValue({ ok: true, data: review });
  vi.mocked(readDeletionConfiguration).mockResolvedValue({
    ok: true,
    data: config,
  });
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});
describe("E4 Admin controls", () => {
  it("opens the read-only review from the archived property's action menu only for TENANT_ADMIN", async () => {
    await render(createElement(PropertyLifecycleActions, { property, presentation: "menu", canManageDeletion: false }));
    expect(screen.queryByText("Eliminación definitiva")).toBeNull();
    expect(readDeletionReview).not.toHaveBeenCalled();

    await act(async () => root.render(createElement(ToastProvider, null,
      createElement(PropertyLifecycleActions, { property, presentation: "menu", canManageDeletion: true }))));
    expect(readDeletionReview).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Más acciones de la propiedad" })));
    await act(async () => fireEvent.click(screen.getByRole("menuitem", { name: "Eliminación definitiva" })));
    await waitFor(() => expect(readDeletionReview).toHaveBeenCalledWith(property.id));
    expect(screen.getByText("Revisión de eliminación definitiva")).toBeTruthy();
    expect(requestPropertyDeletion).not.toHaveBeenCalled();

    await act(async () => root.render(createElement(ToastProvider, null,
      createElement(PropertyLifecycleActions, { property: { ...property, isActive: true }, presentation: "menu", canManageDeletion: true }))));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Más acciones de la propiedad" })));
    expect(screen.queryByRole("menuitem", { name: "Eliminación definitiva" })).toBeNull();
  });
  it("shows a connection error instead of leaving an apparently usable configuration", async () => {
    vi.mocked(readDeletionConfiguration).mockRejectedValue(
      new Error("network"),
    );
    await render(
      createElement(TenantDeletionConfiguration, { tenantId: "tenant" }),
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "No se pudo conectar",
    );
    expect(
      (screen.getByRole("button", { name: "Habilitar" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
  it.each([
    ["PREPARED", "NOT_STARTED", "Preparada"],
    ["DB_DELETED", "NOT_STARTED", "Eliminación de DB confirmada"],
    ["STORAGE_PENDING", "PENDING", "Limpieza de storage"],
    ["STORAGE_PENDING", "SUCCEEDED", "Invalidación Web"],
    ["FAILED", "PENDING", "Error recuperable"],
    ["COMPLETED", "SUCCEEDED", "Completada"],
    ["ABORTED", "NOT_STARTED", "Cancelada"],
  ] as const)("translates durable %s / %s", (state, storageState, label) => {
    expect(
      deletionStage({
        state,
        storageState,
      } as PropertyDeletionOperationSummary),
    ).toBe(label);
  });
  it("requires exact confirmation to prepare and sends only one idempotent request", async () => {
    let resolve!: (
      value: Awaited<ReturnType<typeof requestPropertyDeletion>>,
    ) => void;
    vi.mocked(requestPropertyDeletion).mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    await render(createElement(PropertyDeletionPanel, { property }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Eliminar definitivamente" }),
      ).toBeTruthy(),
    );
    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: "Eliminar definitivamente" }),
      ),
    );
    const input = screen.getByLabelText("Escribí ELIMINAR para confirmar");
    const dialog = screen.getByRole("dialog");
    const submit = screen.getByRole("button", {
      name: "Solicitar eliminación",
    }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    act(() => fireEvent.change(input, { target: { value: "eliminar" } }));
    expect(submit.disabled).toBe(true);
    act(() => fireEvent.change(input, { target: { value: "ELIMINAR" } }));
    expect(submit.disabled).toBe(false);
    expect(canConfirmDeletion(review, "ELIMINAR")).toBe(false);
    expect(canRequestDeletion(review, "ELIMINAR")).toBe(true);
    expect(dialog.textContent).toContain("SYN-1");
    expect(dialog.textContent).toContain("irreversible");
    await act(async () => {
      fireEvent.click(submit);
      fireEvent.click(submit);
    });
    expect(requestPropertyDeletion).toHaveBeenCalledTimes(1);
    expect(vi.mocked(requestPropertyDeletion).mock.calls[0]?.[0]).toBe(
      property.id,
    );
    expect(vi.mocked(requestPropertyDeletion).mock.calls[0]?.[1]).toMatch(
      /^[0-9a-f-]{36}$/,
    );
    expect(vi.mocked(requestPropertyDeletion).mock.calls[0]?.[2]).toBe(
      "ELIMINAR",
    );
    await act(async () =>
      resolve({
        ok: true,
        executionError:
          "Solicitud registrada. La eliminación sigue bloqueada por la acreditación técnica pendiente.",
        data: {
          id: "synthetic-op",
          state: "PREPARED",
        } as PropertyDeletionOperationSummary,
      }),
    );
    expect(push).toHaveBeenCalledWith("/propiedades/eliminacion/synthetic-op");
    expect(document.body.textContent).not.toContain(
      "Eliminación completada y verificada.",
    );
    expect(document.body.textContent).toContain(
      "acreditación técnica pendiente",
    );
    expect(abortPropertyDeletion).not.toHaveBeenCalled();
  });
  it.each(["active", "off", "failed"])(
    "does not offer deletion when %s",
    async (state) => {
      if (state === "off")
        vi.mocked(readDeletionReview).mockResolvedValue({
          ok: true,
          data: {
            ...review,
            eligible: false,
            capabilityEnabled: false,
            reasons: ["CAPABILITY_DISABLED"],
          },
        });
      if (state === "failed")
        vi.mocked(readDeletionReview).mockResolvedValue({
          ok: false,
          message: "No disponible",
        });
      await render(
        createElement(PropertyDeletionPanel, {
          property: { ...property, isActive: state === "active" },
        }),
      );
      await waitFor(() => expect(readDeletionReview).toHaveBeenCalled());
      await act(async () => {});
      expect(
        screen.queryByRole("button", { name: "Eliminar definitivamente" }),
      ).toBeNull();
    },
  );
  it("reports blocking history/ownership and never exposes raw enum labels", async () => {
    vi.mocked(readDeletionReview).mockResolvedValue({
      ok: true,
      data: {
        ...review,
        eligible: false,
        reasons: ["HISTORICAL_CONTRACTS", "OWNERSHIP_UNVERIFIED"],
      },
    });
    await render(createElement(PropertyDeletionPanel, { property }));
    await waitFor(() =>
      expect(screen.getByText(/antecedentes contractuales/)).toBeTruthy(),
    );
    expect(document.body.textContent).not.toContain("OWNERSHIP_UNVERIFIED");
    expect(document.body.textContent).toContain("titularidad");
  });
  it("confirms SU changes with CAS and suppresses a duplicate click", async () => {
    let resolve!: (
      value: Awaited<ReturnType<typeof updateDeletionConfiguration>>,
    ) => void;
    vi.mocked(updateDeletionConfiguration).mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    await render(
      createElement(TenantDeletionConfiguration, { tenantId: "tenant" }),
    );
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Habilitar" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    act(() =>
      fireEvent.click(screen.getByRole("button", { name: "Habilitar" })),
    );
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
      fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    });
    expect(updateDeletionConfiguration).toHaveBeenCalledTimes(1);
    expect(updateDeletionConfiguration).toHaveBeenCalledWith("tenant", {
      enabled: true,
      expectedVersion: 4,
    });
    await act(async () =>
      resolve({ ok: true, data: { ...config, enabled: true, version: 5 } }),
    );
    expect(screen.getByText("Habilitada · Versión 5")).toBeTruthy();
  });
  it("invalidates stale configuration after a failed save", async () => {
    vi.mocked(updateDeletionConfiguration).mockResolvedValue({
      ok: false,
      message: "La configuración cambió.",
    });
    await render(
      createElement(TenantDeletionConfiguration, { tenantId: "tenant" }),
    );
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Habilitar" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    act(() =>
      fireEvent.click(screen.getByRole("button", { name: "Habilitar" })),
    );
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Confirmar" })),
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Habilitar",
          hidden: true,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(screen.getByText("Estado no disponible")).toBeTruthy();
  });
  it("only COMPLETED reports completion and renders recoverable failure", async () => {
    const op = {
      id: "operation",
      state: "FAILED",
      storageState: "SUCCEEDED",
      webState: "FAILED",
    } as PropertyDeletionOperationSummary;
    expect(deletionStage({ ...op, state: "STORAGE_PENDING" })).toBe(
      "Invalidación Web",
    );
    expect(
      deletionStage({
        ...op,
        state: "DB_DELETED",
        storageState: "NOT_STARTED",
      }),
    ).toBe("Eliminación de DB confirmada");
    await render(createElement(DeletionOperationStatus, { operation: op }));
    expect(screen.getByText("Error recuperable")).toBeTruthy();
    expect(document.body.textContent).toContain("todavía no está completado");
    expect(deletionStage({ ...op, state: "COMPLETED" })).toBe("Completada");
  });
});
