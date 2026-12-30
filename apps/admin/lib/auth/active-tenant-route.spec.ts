import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ cookies: vi.fn(), getApiBaseUrl: vi.fn(), build: vi.fn(), clear: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/api/client", () => ({ getApiBaseUrl: mocks.getApiBaseUrl }));
vi.mock("@/lib/auth/active-tenant", () => ({ buildActiveTenantCookie: mocks.build, clearActiveTenantCookieOptions: mocks.clear }));

import { POST } from "@/app/api/auth/active-tenant/route";

function request(tenantId: string | null) {
  return new Request("http://localhost/api/auth/active-tenant", { method: "POST", body: JSON.stringify({ tenantId }) });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getApiBaseUrl.mockReturnValue("http://localhost:3002");
  mocks.cookies.mockResolvedValue({ get: () => ({ value: "access-token" }) });
  mocks.clear.mockReturnValue({ name: "activeTenantId", value: "", path: "/", maxAge: 0 });
  mocks.build.mockImplementation((id: string) => ({ name: "activeTenantId", value: id, path: "/" }));
});

describe("switch to global platform", () => {
  it("clears only the tenant cookie after SUPER_ADMIN verification", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ role: "SUPER_ADMIN" }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const result = await POST(request(null));
    expect(result.status).toBe(200);
    expect(result.cookies.get("activeTenantId")?.value).toBe("");
    expect(mocks.clear).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
  it("denies non-SU and unauthenticated callers without clearing context", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ role: "TENANT_ADMIN" }), { status: 200 })));
    expect((await POST(request(null))).status).toBe(403);
    expect(mocks.clear).not.toHaveBeenCalled();
    mocks.cookies.mockResolvedValue({ get: () => undefined });
    expect((await POST(request(null))).status).toBe(401);
    vi.unstubAllGlobals();
  });
  it("keeps the existing active-tenant validation for impersonation", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ role: "SUPER_ADMIN" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: "tenant-a", status: "ACTIVE" }]), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const result = await POST(request("tenant-a"));
    expect(result.status).toBe(200);
    expect(result.cookies.get("activeTenantId")?.value).toBe("tenant-a");
    expect(mocks.build).toHaveBeenCalledWith("tenant-a");
    expect(mocks.clear).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
