// Production Next HTTP contract against an in-process synthetic API. No DB/R2.
import assert from "node:assert/strict";
import process from "node:process";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("..", import.meta.url));
const next = fileURLToPath(
  new URL("../../../node_modules/next/dist/bin/next", import.meta.url),
);
const tenantId = "retirement-http-tenant",
  siteId = "retirement-http-site",
  deploymentId = "retirement-http-release";
const secret = randomBytes(32).toString("hex");
let retired = false,
  down = false;
const payload = {
  protocolVersion: 1,
  taskId: "a".repeat(64),
  tenantId,
  siteId,
  deploymentId,
  operationId: "synthetic-operation",
  propertyId: "synthetic-property",
  revision: 2,
  retiredSlugs: ["retired-house", "old-alias"],
};
const payloadDigest = "b".repeat(64);
const card = (slug) => ({
  id: `id-${slug}`,
  slug,
  title: `Synthetic ${slug}`,
  description: null,
  propertyType: "HOUSE",
  city: "Synthetic",
  neighborhood: null,
  provinceId: null,
  localityId: null,
  neighborhoodId: null,
  coverImage: { url: null, storageKey: null, altText: null },
  price: 100,
  currency: "USD",
  bedrooms: 2,
  bathrooms: 1,
  totalArea: 60,
  listingType: "SALE",
  listingStatus: "ACTIVE",
});
const detail = (slug) => ({
  ...card(slug),
  province: "Synthetic",
  country: "AR",
  latitude: null,
  longitude: null,
  condition: null,
  rooms: 3,
  halfBathrooms: null,
  parkingSpaces: null,
  coveredArea: null,
  uncoveredArea: null,
  lotFront: null,
  lotDepth: null,
  yearBuilt: null,
  orientation: null,
  layout: null,
  brightness: null,
  gallery: [],
  features: [],
  availableListingTypes: ["SALE"],
  price: { amount: 100, currency: "USD", label: null },
  listing: {
    id: "synthetic-listing",
    listingType: "SALE",
    listingStatus: "ACTIVE",
    isFeatured: true,
    publishedAt: null,
    expensesAmount: null,
    expensesCurrency: null,
    primaryPrice: { amount: 100, currency: "USD", label: null },
  },
});
const api = createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  const url = new URL(req.url, "http://fixture");
  const json = (value, status = 200) => {
    res.statusCode = status;
    res.end(JSON.stringify(value));
  };
  if (down) return json({ error: "synthetic unavailable" }, 503);
  if (url.pathname.startsWith("/public/property-publication")) {
    const slug = decodeURIComponent(url.pathname.split("/")[3] ?? "");
    const state =
      !slug || slug === "live-house" || (!retired && slug === "retired-house")
        ? "AVAILABLE"
        : retired && payload.retiredSlugs.includes(slug)
          ? "GONE"
          : "NOT_FOUND";
    return json({ revision: retired ? 2 : 1, state });
  }
  if (url.pathname.startsWith("/internal/property-retirement/tasks/"))
    return json({ payload, payloadDigest, authority: true });
  if (url.pathname === "/public/properties/featured")
    return json(
      (retired ? ["live-house"] : ["retired-house", "live-house"]).map(card),
    );
  if (url.pathname === "/public/properties") {
    const data = (
      retired ? ["live-house"] : ["retired-house", "live-house"]
    ).map(card);
    return json({
      data,
      meta: { page: 1, limit: 100, total: data.length, totalPages: 1 },
    });
  }
  if (url.pathname.startsWith("/public/properties/")) {
    const slug = url.pathname.split("/")[3];
    return json(detail(slug));
  }
  if (url.pathname === "/public/developments")
    return json({
      data: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 0 },
    });
  if (url.pathname.startsWith("/geo/")) return json([]);
  return json({ error: "not found" }, 404);
});
api.listen(0, "127.0.0.1");
await once(api, "listening");
const apiUrl = `http://127.0.0.1:${api.address().port}`;
const portServer = createServer();
portServer.listen(0, "127.0.0.1");
await once(portServer, "listening");
const port = portServer.address().port;
await new Promise((resolve) => portServer.close(resolve));
const env = {
  ...process.env,
  NODE_ENV: "production",
  TENANT_ID: tenantId,
  API_URL: apiUrl,
  NEXT_PUBLIC_API_URL: apiUrl,
  PROPERTY_WEB_SITE_ID: siteId,
  PROPERTY_WEB_DEPLOYMENT_ID: deploymentId,
  PROPERTY_RETIREMENT_SECRET: secret,
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${port}`,
  NEXT_TELEMETRY_DISABLED: "1",
};
let server;
const origin = `http://127.0.0.1:${port}`;
const get = (p, headers) => fetch(origin + p, { redirect: "manual", headers });
try {
  const build = spawn(process.execPath, [next, "build"], {
    cwd,
    env,
    stdio: "inherit",
  });
  const [code] = await once(build, "exit");
  assert.equal(code, 0, "Next production build");
  server = spawn(
    process.execPath,
    [next, "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { cwd, env, stdio: ["ignore", "pipe", "pipe"] },
  );
  let startup = "";
  server.stdout.on("data", (chunk) => {
    startup += chunk.toString();
  });
  server.stderr.on("data", (chunk) => process.stderr.write(chunk));
  const deadline = Date.now() + 30000;
  while (!startup.includes("Ready") && Date.now() < deadline) {
    if (server.exitCode !== null) throw Error("Next exited");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(startup.includes("Ready"), "Next started");
  for (const p of [
    "/",
    "/propiedades",
    "/propiedades?listingType=SALE",
    "/sitemap.xml",
    "/propiedades/retired-house",
    "/propiedades/live-house",
  ]) {
    const response = await get(p);
    const body = await response.text();
    assert.equal(response.status, 200, `${p} before retirement`);
    assert.match(body, /retired-house/);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  retired = true;
  for (const slug of payload.retiredSlugs)
    for (const query of [
      "",
      "?listingType=SALE",
      "?listingType=RENT",
      "?listingType=TEMPORARY_RENT",
    ])
      for (const headers of [
        {},
        { rsc: "1" },
        { "next-router-prefetch": "1" },
      ]) {
        const response = await get(`/propiedades/${slug}${query}`, headers);
        assert.equal(response.status, 410);
        assert.equal(response.headers.get("location"), null);
        assert.equal(response.headers.get("x-property-state"), "GONE");
        assert.match(response.headers.get("cache-control"), /no-store/);
        assert.match(await response.text(), /Propiedad retirada/);
      }
  assert.equal((await get("/propiedades/never-existed")).status, 404);
  const post = (body, token = secret) =>
    fetch(`${origin}/api/internal/property-retirement`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  assert.equal((await post({ payload, payloadDigest }, "wrong")).status, 401);
  assert.equal(
    (await post({ payload: { ...payload, tenantId: "other" }, payloadDigest }))
      .status,
    400,
  );
  assert.equal(
    (await post({ payload, payloadDigest: "c".repeat(64) })).status,
    409,
  );
  for (let i = 0; i < 2; i++) {
    const response = await post({ payload, payloadDigest });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).outcome, "INVALIDATED");
  }
  for (const p of [
    "/",
    "/propiedades",
    "/propiedades?listingType=SALE",
    "/propiedades?listingType=RENT&page=2",
    "/propiedades?propertyType=HOUSE&bedrooms=2",
    "/sitemap.xml",
    "/propiedades/live-house",
  ]) {
    const response = await get(p);
    const body = await response.text();
    assert.equal(response.status, 200, p);
    assert.doesNotMatch(body, /retired-house/);
    assert.equal(response.headers.get("x-property-revision"), "2");
    assert.match(response.headers.get("cache-control"), /no-store/);
    if (p === "/") {
      assert.match(body, /data-property-publication="featured"/);
      assert.match(body, /data-property-publication="recent"/);
    }
    if (p.startsWith("/propiedades") && !p.includes("/live-house"))
      assert.match(body, /data-property-publication="list"/);
  }
  down = true;
  for (const p of [
    "/",
    "/propiedades",
    "/propiedades/retired-house",
    "/sitemap.xml",
  ])
    assert.equal((await get(p)).status, 503);
  console.log(
    "Next 16 production HTTP: live pages, warm cache withdrawal, aliases, 410/404, RSC/prefetch, list/filter/related/sitemap, auth/replay, outage: PASS",
  );
} finally {
  if (server) {
    server.kill();
    await once(server, "exit");
  }
  api.closeAllConnections();
  await new Promise((resolve) => api.close(resolve));
}
