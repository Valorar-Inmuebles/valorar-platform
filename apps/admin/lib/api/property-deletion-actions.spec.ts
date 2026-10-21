import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, ApiError } from "./client";
import { requestPropertyDeletion } from "./property-deletion-actions";

vi.mock("./client", async (original) => ({
  ...(await original<typeof import("./client")>()),
  apiFetch: vi.fn(),
}));
vi.mock("../auth/require-super-admin", () => ({
  requireSuperAdminSession: vi.fn(),
}));

const prepared = { id: "operation", state: "PREPARED", dbDeletedAt: null };

beforeEach(() => vi.resetAllMocks());

describe("permanent deletion orchestration", () => {
  it("keeps the durable operation when the engine's fixed gate rejects execution", async () => {
    vi.mocked(apiFetch)
      .mockResolvedValueOnce(prepared)
      .mockRejectedValueOnce(
        new ApiError("blocked", 409, { code: "E3_NOT_READY" }),
      );
    const result = await requestPropertyDeletion(
      "property",
      "same-key",
      "ELIMINAR",
    );
    expect(apiFetch).toHaveBeenNthCalledWith(
      1,
      "/properties/property/permanent-deletion-request",
      {
        method: "POST",
        body: JSON.stringify({
          idempotencyKey: "same-key",
          confirmation: "ELIMINAR",
        }),
        cache: "no-store",
      },
    );
    expect(apiFetch).toHaveBeenNthCalledWith(
      2,
      "/properties/permanent-deletion-operations/operation/execute",
      {
        method: "POST",
        body: JSON.stringify({ confirmation: "ELIMINAR" }),
        cache: "no-store",
      },
    );
    expect(result).toMatchObject({
      ok: true,
      data: prepared,
      executionError: expect.stringContaining("bloqueada"),
    });
  });

  it("does not lose the operation or claim completion on an ambiguous execution response", async () => {
    vi.mocked(apiFetch)
      .mockResolvedValueOnce(prepared)
      .mockRejectedValueOnce(new Error("timeout"));
    expect(
      await requestPropertyDeletion("property", "same-key", "ELIMINAR"),
    ).toMatchObject({
      ok: true,
      data: prepared,
      executionError: expect.stringContaining("No se pudo confirmar"),
    });
    expect(apiFetch).toHaveBeenCalledTimes(2);
  });

  it("never executes after preparation fails", async () => {
    vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError("denied", 403, {}));
    expect(
      await requestPropertyDeletion("property", "same-key", "ELIMINAR"),
    ).toMatchObject({ ok: false });
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it.each(["ABORTED", "COMPLETED", "FAILED", "DB_DELETED", "STORAGE_PENDING"])(
    "does not execute replayed %s",
    async (state) => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ ...prepared, state });
      expect(
        await requestPropertyDeletion("property", "same-key", "ELIMINAR"),
      ).toMatchObject({ ok: true, data: { state } });
      expect(apiFetch).toHaveBeenCalledTimes(1);
    },
  );

  it("returns the engine's durable result without manufacturing COMPLETED", async () => {
    vi.mocked(apiFetch)
      .mockResolvedValueOnce(prepared)
      .mockResolvedValueOnce({
        ...prepared,
        state: "DB_DELETED",
        dbDeletedAt: "2026-10-20T00:00:00Z",
      });
    expect(
      await requestPropertyDeletion("property", "same-key", "ELIMINAR"),
    ).toMatchObject({
      ok: true,
      data: { state: "DB_DELETED" },
      executionError: null,
    });
  });
});
