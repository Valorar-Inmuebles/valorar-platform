import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";

const mocks = vi.hoisted(() => ({ session: vi.fn(), create: vi.fn(), update: vi.fn(), impact: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/api/real-estate-catalog", () => ({ createCatalog: mocks.create, updateCatalog: mocks.update, catalogImpact: mocks.impact }));
import { realEstateCreateAction, realEstateImpactAction, realEstateUpdateAction } from "@/lib/api/real-estate-catalog-actions";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ user: { role: "SUPER_ADMIN", tenantId: null } });
});

describe("acciones SU del catálogo", () => {
  it("consulta impacto por nivel e identificador sin enviar campos del formulario", async () => {
    mocks.impact.mockResolvedValue({ impactToken: "token", properties: 0 });
    expect(await realEstateImpactAction("features", "feature-id")).toMatchObject({ ok: true, value: { impactToken: "token" } });
    expect(mocks.impact).toHaveBeenCalledExactlyOnceWith("features", "feature-id");
  });
  it("devuelve el rechazo de solo lectura como resultado visible sin lanzar error RSC ni reintentar", async () => {
    mocks.create.mockRejectedValue(new ApiError("RealData es un entorno visual de sólo lectura.", 403, { message: "RealData es un entorno visual de sólo lectura." }));
    const result = await realEstateCreateAction("features", { name: "Tabla de planchar", slug: "tabla-de-planchar", groupId: "g", category: "GENERAL" });
    expect(result).toMatchObject({ ok: false, status: 403, message: expect.stringContaining("solo lectura") });
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });
  it("devuelve éxito de alta y edición, preservando el token de impacto", async () => {
    mocks.create.mockResolvedValue({ id: "f" });
    mocks.update.mockResolvedValue({ id: "f", name: "Tabla de planchar" });
    expect(await realEstateCreateAction("features", { name: "Tabla de planchar" })).toMatchObject({ ok: true, value: { id: "f" } });
    expect(await realEstateUpdateAction("features", "f", { name: "Tabla de planchar", impactToken: "token" })).toMatchObject({ ok: true, value: { id: "f" } });
    expect(mocks.update).toHaveBeenCalledWith("features", "f", { name: "Tabla de planchar", impactToken: "token" });
  });
  it("no invita a duplicar un alta cuyo resultado HTTP 500 es incierto", async () => {
    mocks.create.mockRejectedValue(new ApiError("Internal server error", 500, { message: "Internal server error" }));
    expect(await realEstateCreateAction("features", { name: "Tabla de planchar" })).toMatchObject({ ok: false, status: 500, message: expect.stringContaining("comprobar si el registro aparece") });
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });
  it("bloquea escrituras cuando el actor no es SU global", async () => {
    mocks.session.mockResolvedValue({ user: { role: "TENANT_ADMIN", tenantId: "t" } });
    expect(await realEstateCreateAction("features", { name: "Tabla de planchar" })).toMatchObject({ ok: false });
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
