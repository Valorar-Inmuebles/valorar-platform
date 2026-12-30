import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api/client";

type Context = { params: Promise<{ segments: string[] }> };

export async function GET(request: Request, context: Context) {
  const { segments } = await context.params;
  const path = segments.map((segment) => encodeURIComponent(segment)).join("/");
  if (
    !/^(countries|provinces\/[^/]+\/(?:departments|caba-neighborhoods)|departments\/[^/]+\/localities|localities\/[^/]+(?:\/neighborhoods)?)$/.test(
      path,
    )
  ) {
    return NextResponse.json(
      { message: "Ruta geográfica desconocida." },
      { status: 404 },
    );
  }
  try {
    const data = await apiFetch<unknown>(
      `/geo/v2/${path}${new URL(request.url).search}`,
      { cache: "no-store" },
    );
    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(error.body ?? { message: error.message }, {
        status: error.status,
      });
    }
    return NextResponse.json(
      { message: "No se pudo consultar el catálogo geográfico." },
      { status: 502 },
    );
  }
}
