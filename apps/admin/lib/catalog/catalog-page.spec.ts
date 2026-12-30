import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ list: vi.fn(), session: vi.fn() }));
vi.mock("@/lib/api/real-estate-catalog", () => ({ listCatalog: mocks.list }));
vi.mock("@/lib/auth/require-super-admin", () => ({ requireSuperAdminSession: mocks.session }));

import CatalogView from "@/app/(dashboard)/plataforma/catalogo-inmobiliario/[view]/page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ user: { role: "SUPER_ADMIN", tenantId: null } });
  mocks.list.mockImplementation((level: string) => Promise.resolve({ items: level === "features" ? Array.from({ length: 44 }, (_, id) => ({ id: String(id), name: `Característica ${id}`, isActive: true })) : [], total: level === "features" ? 44 : 0, page: 1, limit: 100 }));
});

describe("pantalla de características", () => {
  it("consulta todas las 44 características en la vista inicial sin filtros", async () => {
    await CatalogView({ params: Promise.resolve({ view: "caracteristicas" }), searchParams: Promise.resolve({}) });
    const reads = mocks.list.mock.calls.filter(([level]) => level === "features") as Array<[string, URLSearchParams]>;
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.every(([, query]) => query.get("limit") === "100" && !query.has("q") && !query.has("isActive"))).toBe(true);
  });
});
