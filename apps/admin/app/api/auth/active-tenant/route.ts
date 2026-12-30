import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/api/client";
import { buildActiveTenantCookie, clearActiveTenantCookieOptions } from "@/lib/auth/active-tenant";
import { ACCESS_TOKEN_COOKIE } from "@/lib/auth/constants";
import type { AuthUser } from "@/lib/auth/types";
import type { PlatformTenantOption } from "@/lib/api/types/platform-tenant";

type ActiveTenantBody = {
  tenantId?: string | null;
};

export async function POST(request: Request) {
  let body: ActiveTenantBody;

  try {
    body = (await request.json()) as ActiveTenantBody;
  } catch {
    return NextResponse.json(
      { message: "Cuerpo de solicitud inválido." },
      { status: 400 },
    );
  }

  const returnToPlatform = body.tenantId === null;
  const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : null;

  if (!returnToPlatform && !tenantId) {
    return NextResponse.json(
      { message: "tenantId es obligatorio." },
      { status: 400 },
    );
  }

  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;

  if (!accessToken) {
    return NextResponse.json({ message: "No autenticado." }, { status: 401 });
  }

  const authHeaders = {
    Accept: "application/json",
    Cookie: `${ACCESS_TOKEN_COOKIE}=${accessToken}`,
  };

  const meResponse = await fetch(`${getApiBaseUrl()}/auth/me`, {
    headers: authHeaders,
    cache: "no-store",
  });

  if (!meResponse.ok) {
    return NextResponse.json({ message: "No autenticado." }, { status: 401 });
  }

  const user = (await meResponse.json()) as AuthUser;

  if (user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { message: "Solo SUPER_ADMIN puede seleccionar tenant." },
      { status: 403 },
    );
  }

  if (returnToPlatform) {
    const response = NextResponse.json({ ok: true, tenantId: null });
    response.cookies.set(clearActiveTenantCookieOptions());
    return response;
  }

  const optionsResponse = await fetch(`${getApiBaseUrl()}/platform/tenants/options`, {
    headers: authHeaders,
    cache: "no-store",
  });

  if (!optionsResponse.ok) {
    return NextResponse.json(
      { message: "No se pudo validar la inmobiliaria." },
      { status: optionsResponse.status },
    );
  }

  const options = (await optionsResponse.json()) as PlatformTenantOption[];
  const selected = options.find((option) => option.id === tenantId);

  if (!selected) {
    return NextResponse.json(
      { message: "Inmobiliaria no encontrada o suspendida." },
      { status: 400 },
    );
  }

  const response = NextResponse.json({ ok: true, tenantId });
  response.cookies.set(buildActiveTenantCookie(tenantId!));
  return response;
}
