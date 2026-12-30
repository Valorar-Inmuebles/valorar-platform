import { beforeEach, describe, expect, it, vi } from "vitest";
import { searchPropertyLocationAction } from "@/lib/api/property-location-search-actions";
import { ApiError, apiFetch } from "@/lib/api/client";

vi.mock("@/lib/api/client", () => ({
  ApiError: class ApiError extends Error {
    constructor(message: string, public status: number, public body: unknown) { super(message); }
  },
  apiFetch: vi.fn(),
}));

const address = { street: "Avenida", provinceId: "prov", localityId: "loc", country: "AR" as const };
beforeEach(() => vi.mocked(apiFetch).mockReset());

describe("location search messages", () => {
  it("blocks incomplete street before any network request", async () => {
    expect(await searchPropertyLocationAction({ ...address, street: "A" })).toMatchObject({ ok: false, field: "street" });
    expect(apiFetch).not.toHaveBeenCalled();
  });
  it("maps a known DTO error to its field in Spanish", async () => {
    vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError("street must be longer than or equal to 2 characters", 400,
      { message: ["street must be longer than or equal to 2 characters"] }));
    expect(await searchPropertyLocationAction(address)).toMatchObject({
      ok: false, field: "street", error: "Ingresá una calle válida de al menos 2 caracteres para buscar.",
    });
  });
  it("uses a safe Spanish connection message for transport failures", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(apiFetch).mockRejectedValueOnce(new Error("fetch failed"));
    expect(await searchPropertyLocationAction(address)).toMatchObject({ ok: false,
      error: "No se pudo conectar con el servicio de búsqueda. Revisá la conexión e intentá de nuevo." });
    expect(log).toHaveBeenCalledWith("Property location search failed", { status: "network-or-unexpected" });
    log.mockRestore();
  });
});
