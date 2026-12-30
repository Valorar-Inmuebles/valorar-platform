import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), tenant: vi.fn(), properties: vi.fn(), contracts: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/auth/active-tenant", () => ({ getActiveTenantId: mocks.tenant }));
vi.mock("@/lib/api/property-list", () => ({ getPropertyList: mocks.properties }));
vi.mock("@/lib/api/rental", () => ({ listRentalContracts: mocks.contracts }));

import { GET } from "@/app/api/global-search/route";

const request = (query: string) => new Request(`http://localhost/api/global-search?q=${encodeURIComponent(query)}`);
beforeEach(() => {
  vi.resetAllMocks();
  mocks.tenant.mockResolvedValue("tenant-a");
  mocks.session.mockResolvedValue({ user: { role: "TENANT_ADMIN", tenantId: "tenant-a", permissions: ["property.read", "rental.read"] } });
  mocks.properties.mockResolvedValue({ items: [{ id: "p1", title: "Casa", internalCode: "P-1" }] });
  mocks.contracts.mockResolvedValue({ items: [{ id: "c1", internalNumber: "ALQ-1", propertyAddressSnapshot: "Calle 123", parties: [] }] });
});

describe("global search authorization and bounded reads", () => {
  it("does not call either API before two characters or without a session", async () => {
    expect((await GET(request("x"))).status).toBe(400);
    mocks.session.mockResolvedValue(null);
    expect((await GET(request("casa"))).status).toBe(401);
    expect(mocks.properties).not.toHaveBeenCalled();
    expect(mocks.contracts).not.toHaveBeenCalled();
  });

  it("requires a selected tenant for super admin", async () => {
    mocks.session.mockResolvedValue({ user: { role: "SUPER_ADMIN", tenantId: null, permissions: ["property.read", "rental.read"] } });
    mocks.tenant.mockResolvedValue(null);
    expect((await GET(request("casa"))).status).toBe(403);
    expect(mocks.properties).not.toHaveBeenCalled();
  });

  it("only calls authorized categories and limits projected results", async () => {
    mocks.session.mockResolvedValue({ user: { role: "TENANT_ADMIN", tenantId: "tenant-a", permissions: ["rental.read"] } });
    const response = await GET(request("ALQ"));
    expect(response.status).toBe(200);
    expect(mocks.properties).not.toHaveBeenCalled();
    expect(mocks.contracts).toHaveBeenCalledWith({ search: "ALQ", page: 1, pageSize: 5 });
    expect(await response.json()).toEqual({ properties: [], contracts: [{ id: "c1", label: "ALQ-1", detail: "Calle 123 · Sin inquilino", href: "/alquileres/c1" }] });
  });

  it("uses the scoped property read model without fetching complete inventories", async () => {
    const response = await GET(request("Casa"));
    expect(response.status).toBe(200);
    expect(mocks.properties).toHaveBeenCalledWith(expect.objectContaining({ search: "Casa", page: 1, pageSize: 20 }));
    expect((await response.json()).properties).toEqual([{ id: "p1", label: "Casa", detail: "P-1", href: "/propiedades/p1" }]);
  });
});
