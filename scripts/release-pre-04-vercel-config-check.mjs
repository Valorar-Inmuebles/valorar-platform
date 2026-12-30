import { createHash, timingSafeEqual } from "node:crypto";

if (process.env.RELEASE_PRE04_VERIFY !== "true") {
  process.exit(0);
}

const project = process.argv[2];
if (project !== "web" && project !== "admin") {
  console.error("PRE04 config check: invalid project");
  process.exit(1);
}

const expectedApi = "https://api-production-ddc8a.up.railway.app";
const actualApi = process.env.API_URL?.replace(/\/$/, "");
const expectedProjectId =
  project === "web"
    ? "prj_K7qkOiC6oLetIGMxye2GiY1w63NE"
    : "prj_NLQksfskP661WpDXnGiTkDYxcWSK";
const checks = {
  context:
    process.env.VERCEL_ENV === "production" &&
    process.env.VERCEL_PROJECT_ID === expectedProjectId,
  api: actualApi === expectedApi,
};

if (project === "web") {
  const expectedHash = process.env.RELEASE_PRE04_EXPECTED_TENANT_SHA256;
  const actualTenant = process.env.TENANT_ID;
  let tenantMatches = false;
  if (actualTenant && expectedHash && /^[a-f0-9]{64}$/.test(expectedHash)) {
    const actualHash = createHash("sha256").update(actualTenant).digest();
    tenantMatches = timingSafeEqual(actualHash, Buffer.from(expectedHash, "hex"));
  }
  checks.tenant = tenantMatches;
  checks.canonical =
    process.env.NEXT_PUBLIC_SITE_URL ===
    "https://www.valorarinmuebles.com.ar";
}

for (const [name, matches] of Object.entries(checks)) {
  console.log(`PRE04 ${project} ${name}: ${matches ? "MATCH" : "MISMATCH"}`);
}

if (Object.values(checks).some((matches) => !matches)) {
  process.exitCode = 1;
}
