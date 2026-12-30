import { createHash } from 'node:crypto';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, resolve } from 'node:path';
import { createSearch } from '@repo/geo-text';
import {
  enrichLocalities,
  type BaseDecision,
  type OfficialPlace,
} from '../src/modules/geo/enrich-localities.plan';

const sha = (b: Buffer | string) =>
  createHash('sha256').update(b).digest('hex');
const args = Object.fromEntries(
  process.argv.slice(2).map((x) => {
    const [key, ...value] = x.split('=');
    if (
      !['--source', '--baseline', '--osm', '--output'].includes(key) ||
      !value.length
    )
      throw new Error('Expected --source= --baseline= --osm= --output=');
    return [key, value.join('=')];
  }),
);
if (Object.keys(args).length !== 4 || process.argv.length !== 6)
  throw new Error(
    'Usage: tsx enrich-georef-localities.ts --source=<Georef dir> --baseline=<GEO-07B.2 JSON> --osm=<existing JSONL> --output=<JSON>',
  );
const root = resolve(__dirname, '../../../');
const output = resolve(args['--output']);
if (!output.startsWith(`${root}/`) && !output.startsWith(`${root}\\`))
  throw new Error('Output must be in the worktree');
const source = resolve(args['--source']);
const baselineBytes = readFileSync(resolve(args['--baseline']));
const baseline = JSON.parse(baselineBytes.toString('utf8')) as {
  gate: string;
  decisions: BaseDecision[];
  cases: {
    referenced: string[];
    lanus: string[];
    tigreNordelta: string[];
    caba: string[];
  };
  statistics: { total: number; counts: Record<string, number> };
  sources: {
    georef: {
      provincesSha256: string;
      departmentsSha256: string;
      localitiesSha256: string;
      departmentSnapshot: string;
    };
  };
};
if (
  baseline.gate !== 'GEO-07B.2' ||
  baseline.decisions.length !== 20376 ||
  baseline.statistics.total !== 20376
)
  throw new Error('Unexpected baseline plan');
const read = <T>(file: string, field: string): { rows: T[]; hash: string } => {
  const bytes = readFileSync(resolve(source, file));
  const j = JSON.parse(bytes.toString('utf8')) as Record<string, unknown>;
  const rows = j[field];
  if (
    !Array.isArray(rows) ||
    j.cantidad !== j.total ||
    j.total !== rows.length ||
    !(rows as unknown[]).every(
      (x) =>
        typeof x === 'object' &&
        x !== null &&
        'id' in x &&
        typeof x.id === 'string',
    ) ||
    new Set((rows as Array<{ id: string }>).map((x) => x.id)).size !== j.total
  )
    throw new Error(`Invalid source ${file}`);
  return { rows: rows as T[], hash: sha(bytes) };
};
const original = read<
  OfficialPlace & { centroide?: { lat: number; lon: number } }
>('localidades.json', 'localidades');
const census = read<
  OfficialPlace & { centroide?: { lat: number; lon: number } }
>('localidades_censales.json', 'localidades_censales');
const settlements = read<
  OfficialPlace & { centroide?: { lat: number; lon: number } }
>('asentamientos.json', 'asentamientos');
const departments = read<{ id: string; provincia: { id: string } }>(
  'departamentos.json',
  'departamentos',
);
const provinces = read<{ id: string }>('provincias.json', 'provincias');
if (
  original.rows.length !== 4028 ||
  census.rows.length !== 4022 ||
  settlements.rows.length !== 14466 ||
  departments.rows.length !== 529 ||
  original.hash !== baseline.sources.georef.localitiesSha256 ||
  departments.hash !== baseline.sources.georef.departmentsSha256 ||
  provinces.hash !== baseline.sources.georef.provincesSha256 ||
  provinces.rows.length !== 24
)
  throw new Error('Wrong Georef source version or coverage');
const departmentById = new Map(departments.rows.map((x) => [x.id, x]));
for (const [file, rows] of [
  ['original', original.rows],
  ['census', census.rows],
  ['settlements', settlements.rows],
] as const)
  for (const x of rows)
    if (departmentById.get(x.departamento.id)?.provincia.id !== x.provincia.id)
      throw new Error(
        `${file} ${x.id} references an invalid department/province`,
      );
const departmentIds = new Map<string, string>();
for (const decision of baseline.decisions)
  for (const c of decision.candidates) {
    if (
      c.departmentId &&
      departmentIds.has(c.georefDepartmentId) &&
      departmentIds.get(c.georefDepartmentId) !== c.departmentId
    )
      throw new Error(
        `Conflicting internal department ${c.georefDepartmentId}`,
      );
    if (c.departmentId) departmentIds.set(c.georefDepartmentId, c.departmentId);
  }
const entries = enrichLocalities({
  decisions: baseline.decisions,
  original: original.rows,
  census: census.rows,
  settlements: settlements.rows,
  departmentIds,
});
const prior = new Map(baseline.decisions.map((x) => [x.localityId, x]));
const originalById = new Map(original.rows.map((x) => [x.id, x]));
const extraById = new Map(
  [...census.rows, ...settlements.rows].map((x) => [x.id, x]),
);
const priorityIds = new Set([
  ...baseline.cases.referenced,
  ...baseline.cases.lanus,
  ...baseline.cases.tigreNordelta,
  ...baseline.cases.caba,
]);
const selected = entries.filter((x) => priorityIds.has(x.localityId));
const coordinate = (id: string) =>
  (originalById.get(id) ?? extraById.get(id))?.centroide;
const distance = (
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
) => {
  const r = Math.PI / 180,
    dLat = (b.lat - a.lat) * r,
    dLon = (b.lon - a.lon) * r;
  const v =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return (
    Math.round(2 * 6371 * Math.asin(Math.min(1, Math.sqrt(v))) * 1000) / 1000
  );
};
const osmMatches = new Map<
  string,
  Array<{
    osmId: string;
    name: string;
    classes: string[];
    alternativeName: string | null;
    distanceKm: number;
    wikidata: string | null;
  }>
>();
const osmPath = resolve(args['--osm']);
async function run() {
  for await (const line of createInterface({
    input: createReadStream(osmPath),
    crlfDelay: Infinity,
  })) {
    const o = JSON.parse(line) as {
      id: string;
      name: string | null;
      classes: string[];
      coordinates: { lat: number; lon: number } | null;
      tags: Record<string, string>;
    };
    if (!o.coordinates) continue;
    const names = [o.name, o.tags.alt_name, o.tags.official_name].filter(
      (n): n is string => !!n,
    );
    for (const x of selected) {
      const candidateIds = [
        ...(prior.get(x.localityId)?.candidates.map((c) => c.georefId) ?? []),
        ...x.additional.map((c) => c.externalId),
      ];
      if (!names.some((n) => createSearch(n) === createSearch(x.name)))
        continue;
      for (const id of candidateIds) {
        const center = coordinate(id);
        if (!center) continue;
        const km = distance(center, o.coordinates);
        if (km > 3) continue;
        const key = `${x.localityId}:${id}`;
        osmMatches.set(key, [
          ...(osmMatches.get(key) ?? []),
          {
            osmId: o.id,
            name: o.name ?? '',
            classes: o.classes,
            alternativeName: o.tags.alt_name ?? o.tags.official_name ?? null,
            distanceKm: km,
            wikidata: o.tags.wikidata ?? null,
          },
        ]);
      }
    }
  }
  const priority = selected.map((x) => ({
    localityId: x.localityId,
    name: x.name,
    isoCode: x.isoCode,
    baseline: x.before,
    originalCandidates: (prior.get(x.localityId)?.candidates ?? []).map(
      (c) => ({
        georefId: c.georefId,
        georefDepartmentId: c.georefDepartmentId,
        departmentId: c.departmentId,
        censusId: originalById.get(c.georefId)?.localidad_censal?.id ?? null,
        osmHints: osmMatches.get(`${x.localityId}:${c.georefId}`) ?? [],
      }),
    ),
    additional: x.additional.map((c) => ({
      ...c,
      osmHints: osmMatches.get(`${x.localityId}:${c.externalId}`) ?? [],
    })),
    eligibleForAssignment: false,
  }));
  const counts = {
    existing: entries.filter((x) => x.after === 'EXISTING_CANDIDATE').length,
    newCensus: entries.filter((x) => x.after === 'NEW_CENSUS_CANDIDATE').length,
    newSettlement: entries.filter((x) => x.after === 'NEW_SETTLEMENT_DISCOVERY')
      .length,
    unresolved: entries.filter((x) => x.after === 'NO_OFFICIAL_CANDIDATE')
      .length,
    newCandidateRows: entries.reduce((n, x) => n + x.additional.length, 0),
    withDepartmentDisagreement: entries.filter(
      (x) => x.hasDepartmentDisagreement,
    ).length,
    censusCandidateRows: entries.reduce(
      (n, x) =>
        n + x.additional.filter((y) => y.dataset === 'CENSUS_LOCALITY').length,
      0,
    ),
    settlementCandidateRows: entries.reduce(
      (n, x) =>
        n + x.additional.filter((y) => y.dataset === 'SETTLEMENT').length,
      0,
    ),
    eligibleForAssignment: 0,
  };
  const byProvince = new Map<string, typeof entries>();
  for (const entry of entries) {
    const key = entry.isoCode ?? 'UNKNOWN';
    byProvince.set(key, [...(byProvince.get(key) ?? []), entry]);
  }
  const perProvince = [...byProvince]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([iso, rows]) => ({
      iso,
      total: rows.length,
      newCensus: rows.filter((x) => x.after === 'NEW_CENSUS_CANDIDATE').length,
      newSettlement: rows.filter((x) => x.after === 'NEW_SETTLEMENT_DISCOVERY')
        .length,
      unresolved: rows.filter((x) => x.after === 'NO_OFFICIAL_CANDIDATE')
        .length,
    }));
  const plan = {
    gate: 'GEO-07B.2B',
    mode: 'OFFLINE_READ_ONLY',
    baseline: {
      sha256: sha(baselineBytes),
      path: 'apps/api/resultados/geo-07b2-plan.json',
    },
    sources: {
      georef: {
        original: original.hash,
        provinces: provinces.hash,
        census: census.hash,
        settlements: settlements.hash,
        departments: departments.hash,
      },
      osm: {
        sha256: sha(readFileSync(osmPath)),
        file: 'resultados/entidades-osm.jsonl',
        license: 'ODbL-1.0',
      },
    },
    policy:
      'Additional IDs are discovery candidates only; census groupings, settlements, market localities and OSM are distinct. No name or distance proves equivalence. No DB assignment.',
    before: baseline.statistics,
    after: counts,
    perProvince,
    departmentMapping: {
      known: departmentIds.size,
      unknown: departments.rows.length - departmentIds.size,
    },
    priority,
    entries,
  };
  const text = JSON.stringify(plan, null, 2) + '\n';
  if (existsSync(output)) {
    if (readFileSync(output, 'utf8') !== text)
      throw new Error(`Output differs: ${output}`);
  } else {
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, text, { flag: 'wx' });
  }
  console.log(
    JSON.stringify(
      {
        output,
        sha256: sha(text),
        before: plan.before.counts,
        after: counts,
        departmentMapping: plan.departmentMapping,
        priority: priority.filter(
          (x) =>
            baseline.cases.referenced.includes(x.localityId) ||
            baseline.cases.lanus.includes(x.localityId) ||
            baseline.cases.tigreNordelta.includes(x.localityId),
        ),
      },
      null,
      2,
    ),
  );
}
void run().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
