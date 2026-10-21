import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { guardPropertyPublication } from "./property-publication";
import { apiFetch } from "./api/client";
import { getPropertyBySlug } from "./api/public-property";

describe("publication barrier and inventory fetch", () => {
  beforeEach(() => {
    vi.stubEnv("TENANT_ID", "tenant");
    vi.stubEnv("API_URL", "http://127.0.0.1:3999");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:3999");
    vi.stubEnv("PROPERTY_WEB_SITE_ID", "site");
    vi.stubEnv("PROPERTY_WEB_DEPLOYMENT_ID", "release");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it.each([
    ["GONE", 410],
    ["NOT_FOUND", 404],
    ["AVAILABLE", 200],
  ] as const)(
    "returns %s before streaming, including RSC and prefetch",
    async (state, status) => {
      const fetcher = vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(Response.json({ state, revision: 7 })),
        );
      vi.stubGlobal("fetch", fetcher);
      const variants: Record<string, string>[] = [
        {},
        { rsc: "1" },
        { "next-router-prefetch": "1" },
      ];
      for (const headers of variants) {
        const response = await guardPropertyPublication(
          new NextRequest(
            "http://localhost/propiedades/old-alias?tenantId=foreign",
            { headers },
          ),
        );
        expect(response.status).toBe(status);
        expect(response.headers.get("cache-control")).toContain("no-store");
        expect(response.headers.get("x-property-revision")).toBe("7");
      }
      expect(String(fetcher.mock.calls[0]![0])).toContain("tenantId=tenant");
      expect(fetcher.mock.calls[0]![1]).toMatchObject({
        cache: "no-store",
        redirect: "error",
      });
    },
  );
  it("returns 503 instead of interpreting outage or malformed authority as absence", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(Response.json({ revision: 4 }));
    vi.stubGlobal("fetch", fetcher);
    expect(
      (
        await guardPropertyPublication(
          new NextRequest("http://localhost/propiedades/gone"),
        )
      ).status,
    ).toBe(503);
    expect(
      (await guardPropertyPublication(new NextRequest("http://localhost/")))
        .status,
    ).toBe(503);
  });
  it("uses no-store on all inventory queries with tenant tags, retaining other cache policies", async () => {
    const fetcher = vi
      .fn()
      .mockImplementation(() => Promise.resolve(Response.json({ data: [] })));
    vi.stubGlobal("fetch", fetcher);
    for (const path of [
      "/public/properties?tenantId=tenant&page=2",
      "/public/properties/featured?tenantId=tenant",
      "/public/properties/live?tenantId=tenant",
    ])
      await apiFetch(path);
    for (const call of fetcher.mock.calls)
      expect(call[1]).toMatchObject({
        cache: "no-store",
        next: { tags: ["property-inventory:tenant"] },
      });
    await apiFetch("/geo/provinces");
    expect(fetcher.mock.lastCall![1]).toMatchObject({
      next: { revalidate: 300 },
    });
  });
  it("detail helper distinguishes 404 from 410 and outages", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockResolvedValueOnce(new Response("", { status: 410 }))
      .mockResolvedValueOnce(new Response("", { status: 503 }));
    vi.stubGlobal("fetch", fetcher);
    expect(await getPropertyBySlug("missing")).toBeNull();
    await expect(getPropertyBySlug("gone")).rejects.toMatchObject({
      status: 410,
    });
    await expect(getPropertyBySlug("down")).rejects.toMatchObject({
      status: 503,
    });
  });
});
