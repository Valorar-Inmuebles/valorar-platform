import { NextRequest, NextResponse } from "next/server";
import { getApiBaseUrl } from "./api/client";
import { getTenantId } from "./tenant/get-tenant-id";

export const inventoryTag = (tenantId: string) =>
  `property-inventory:${tenantId}`;
export function publicationHeaders(revision: number, state: string) {
  return {
    "Cache-Control": "private, no-store, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
    "X-Property-Protocol": "1",
    "X-Property-Site": process.env.PROPERTY_WEB_SITE_ID ?? "unregistered",
    "X-Property-Deployment":
      process.env.PROPERTY_WEB_DEPLOYMENT_ID ?? "unregistered",
    "X-Property-Revision": String(revision),
    "X-Property-State": state,
  };
}
function terminal(
  status: number,
  title: string,
  revision = 0,
  state = "UNAVAILABLE",
) {
  return new NextResponse(
    `<!doctype html><html lang="es"><head><meta name="robots" content="noindex,nofollow"><title>${title}</title></head><body><main><h1>${title}</h1><a href="/propiedades">Ver propiedades</a></main></body></html>`,
    {
      status,
      headers: {
        ...publicationHeaders(revision, state),
        "Content-Type": "text/html; charset=utf-8",
      },
    },
  );
}
export async function guardPropertyPublication(request: NextRequest) {
  const tenantId = getTenantId();
  if (!tenantId) return terminal(404, "Página no encontrada", 0, "NOT_FOUND");
  try {
    const match = request.nextUrl.pathname.match(/^\/propiedades\/([^/]+)\/?$/);
    const suffix = match
      ? `/${encodeURIComponent(decodeURIComponent(match[1]!))}`
      : "";
    const response = await fetch(
      `${getApiBaseUrl()}/public/property-publication${suffix}?tenantId=${encodeURIComponent(tenantId)}`,
      {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      },
    );
    if (response.status === 404)
      return terminal(404, "Página no encontrada", 0, "NOT_FOUND");
    if (!response.ok)
      return terminal(503, "Servicio temporalmente no disponible");
    const body = (await response.json()) as {
      revision?: number;
      state?: string;
    };
    if (
      !Number.isSafeInteger(body.revision) ||
      body.revision! < 0 ||
      !["AVAILABLE", "NOT_FOUND", "GONE"].includes(body.state ?? "")
    )
      return terminal(503, "Servicio temporalmente no disponible");
    if (body.state === "GONE")
      return terminal(410, "Propiedad retirada", body.revision, "GONE");
    if (body.state === "NOT_FOUND")
      return terminal(
        404,
        "Propiedad no encontrada",
        body.revision,
        "NOT_FOUND",
      );
    const result = NextResponse.next();
    for (const [key, value] of Object.entries(
      publicationHeaders(body.revision!, "AVAILABLE"),
    ))
      result.headers.set(key, value);
    return result;
  } catch {
    return terminal(503, "Servicio temporalmente no disponible");
  }
}
