import { createHash, timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { getApiBaseUrl } from "@/lib/api/client";
import { getTenantId } from "@/lib/tenant/get-tenant-id";
import { inventoryTag } from "@/lib/property-publication";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const secret = process.env.PROPERTY_RETIREMENT_SECRET;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (!secret || secret.length < 32)
    return reply({ error: "NOT_CONFIGURED" }, 503);
  if (
    !timingSafeEqual(
      hash(request.headers.get("authorization") ?? ""),
      hash(`Bearer ${secret}`),
    )
  )
    return reply({ error: "UNAUTHORIZED" }, 401);
  try {
    // Bounded body before JSON parsing. Never accept caller-supplied invalidation paths.
    const reader = request.body?.getReader();
    let size = 0;
    const parts: Uint8Array[] = [];
    if (reader)
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 256000) {
          await reader.cancel();
          return reply({ error: "PAYLOAD_TOO_LARGE" }, 413);
        }
        parts.push(value);
      }
    const input = JSON.parse(Buffer.concat(parts).toString("utf8")) as {
      payload: Record<string, unknown>;
      payloadDigest: string;
    };
    const p = input.payload;
    if (
      !p ||
      p.protocolVersion !== 1 ||
      p.tenantId !== getTenantId() ||
      p.siteId !== process.env.PROPERTY_WEB_SITE_ID ||
      p.deploymentId !== process.env.PROPERTY_WEB_DEPLOYMENT_ID ||
      typeof p.taskId !== "string" ||
      !/^[a-f0-9]{64}$/.test(p.taskId) ||
      !Array.isArray(p.retiredSlugs) ||
      !p.retiredSlugs.length ||
      p.retiredSlugs.length > 1000 ||
      p.retiredSlugs.some(
        (s) => typeof s !== "string" || !/^[a-z0-9-]{1,120}$/.test(s),
      )
    )
      return reply({ error: "CONTEXT" }, 400);
    const authority = await fetch(
      `${getApiBaseUrl()}/internal/property-retirement/tasks/${p.taskId}`,
      {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
        headers: { Authorization: `Bearer ${secret}` },
      },
    );
    if (!authority.ok) return reply({ error: "AUTHORITY" }, 503);
    const stored = (await authority.json()) as {
      payload: Record<string, unknown>;
      payloadDigest: string;
      authority: boolean;
    };
    const canonical = (o: Record<string, unknown>) =>
      JSON.stringify(
        Object.fromEntries(
          Object.entries(o).sort(([a], [b]) => a.localeCompare(b)),
        ),
      );
    if (
      !stored.authority ||
      stored.payloadDigest !== input.payloadDigest ||
      canonical(stored.payload) !== canonical(p)
    )
      return reply({ error: "PAYLOAD_CONFLICT" }, 409);
    revalidateTag(inventoryTag(getTenantId()), { expire: 0 });
    revalidatePath("/");
    revalidatePath("/propiedades");
    revalidatePath("/propiedades/[slug]", "page");
    revalidatePath("/explorar/[...segments]", "page");
    revalidatePath("/sitemap.xml");
    for (const slug of p.retiredSlugs as string[])
      revalidatePath(`/propiedades/${slug}`);
    return reply({
      taskId: p.taskId,
      siteId: p.siteId,
      tenantId: p.tenantId,
      revision: p.revision,
      deploymentId: p.deploymentId,
      payloadDigest: input.payloadDigest,
      outcome: "INVALIDATED",
    });
  } catch {
    return reply({ error: "UNAVAILABLE" }, 503);
  }
}
