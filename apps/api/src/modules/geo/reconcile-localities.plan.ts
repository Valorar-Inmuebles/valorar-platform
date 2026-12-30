import { createSearch } from '@repo/geo-text';
import {
  extractCabaBarrioName,
  normalizeGeoName,
  type ImportLocalidadRow,
} from '../../../prisma/seed-utils/parse-geo-import-sql';
import {
  GEOREF_PROVINCE_ISO,
  type GeorefProvince,
} from './import-departments.plan';

export type SourceLocality = {
  id: string;
  nombre: string;
  categoria: string;
  fuente: string;
  provincia: { id: string };
  departamento: { id: string };
  localidad_censal?: { id: string | null; nombre: string | null };
  centroide?: { lon: number; lat: number };
};
export type CurrentLocality = {
  id: string;
  name: string;
  slug: string;
  search: string;
  postalCode: string | null;
  provinceId: string;
  provinceIso: string | null;
  departmentId: string | null;
  usage: { properties: number; developments: number; contracts: number };
};
export type DepartmentRef = {
  sourceId: string;
  id: string;
  provinceId: string;
};
export type VerifiedRef = {
  localityId: string;
  sourceId: string;
  reviewedById: string | null;
  reviewedAt: string | null;
  method: string | null;
  evidence: unknown;
  reviewedAuthorized: boolean;
};
export type Resolution =
  | 'ACCREDITABLE_EVIDENCE'
  | 'CANDIDATE_UNIQUE'
  | 'MULTIPLE_CANDIDATES'
  | 'NO_MATCH'
  | 'COMMERCIAL_OWN_POSSIBLE'
  | 'TERRITORIAL_CONFLICT';
export type LocalityCandidate = {
  georefId: string;
  name: string;
  category: string;
  censusId: string | null;
  georefDepartmentId: string;
  departmentId: string | null;
  method: 'PROVINCE_ISO_EXACT_NAME' | 'PROVINCE_ISO_NORMALIZED_NAME';
};
export type LocalityDecision = {
  localityId: string;
  name: string;
  slug: string;
  search: string;
  postalCode: string | null;
  provinceId: string;
  isoCode: string | null;
  georefProvinceId: string | null;
  currentDepartmentId: string | null;
  proposedDepartmentId: string | null;
  proposedExternalId: string | null;
  method: string | null;
  resolution: Resolution;
  eligibleForAssignment: boolean;
  usage: CurrentLocality['usage'];
  priority: 'REFERENCED' | 'CABA' | 'STANDARD';
  candidates: LocalityCandidate[];
  evidence: {
    legacy: Array<{
      sourceId: number;
      originalName: string;
      postalCode: string | null;
    }>;
    legacyPostalMatches: boolean;
    searchCollisionIds: string[];
    verifiedReview: { reviewedById: string; reviewedAt: string } | null;
    notes: string[];
  };
};

export function reconcileLocalities(input: {
  localities: CurrentLocality[];
  sourceProvinces: GeorefProvince[];
  sourceLocalities: SourceLocality[];
  departments: DepartmentRef[];
  legacyRows: ImportLocalidadRow[];
  legacyProvinceIsoByKey: Map<string, string>;
  verifiedRefs: VerifiedRef[];
}): {
  decisions: LocalityDecision[];
  searchCollisions: Array<{
    provinceId: string;
    search: string;
    ids: string[];
  }>;
} {
  const sourceProvinceByIso = new Map<string, GeorefProvince>();
  for (const p of input.sourceProvinces) {
    if (
      GEOREF_PROVINCE_ISO[p.id] !== p.iso_id ||
      sourceProvinceByIso.has(p.iso_id)
    )
      throw new Error(`Invalid official province mapping ${p.id}/${p.iso_id}`);
    sourceProvinceByIso.set(p.iso_id, p);
  }
  if (sourceProvinceByIso.size !== 24 || input.sourceLocalities.length !== 4028)
    throw new Error('Unexpected Georef snapshot coverage');
  const departmentBySource = new Map(
    input.departments.map((d) => [d.sourceId, d]),
  );
  if (departmentBySource.size !== 529)
    throw new Error('Expected 529 accredited department source links');
  const valorarProvinceByIso = new Map(
    input.localities.map((l) => [l.provinceIso, l.provinceId]),
  );
  const sourceByProvinceName = new Map<string, SourceLocality[]>();
  for (const source of input.sourceLocalities) {
    const province = input.sourceProvinces.find(
      (p) => p.id === source.provincia?.id,
    );
    const parent = departmentBySource.get(source.departamento?.id);
    if (
      !province ||
      !parent ||
      parent.provinceId !== valorarProvinceByIso.get(province.iso_id)
    ) {
      throw new Error(
        `Invalid Georef locality province/department relation ${source.id}`,
      );
    }
    const key = `${source.provincia.id}:${createSearch(source.nombre)}`;
    sourceByProvinceName.set(key, [
      ...(sourceByProvinceName.get(key) ?? []),
      source,
    ]);
  }
  const legacyByProvinceName = new Map<string, ImportLocalidadRow[]>();
  for (const row of input.legacyRows) {
    if (!row.active) continue;
    const iso = input.legacyProvinceIsoByKey.get(row.provinceKey);
    const name =
      row.provinceKey === 'C' ? extractCabaBarrioName(row.name) : row.name;
    if (!iso || name === null) continue;
    const key = `${iso}:${normalizeGeoName(name)}`;
    legacyByProvinceName.set(key, [
      ...(legacyByProvinceName.get(key) ?? []),
      row,
    ]);
  }
  const collisionsBySearch = new Map<string, CurrentLocality[]>();
  for (const l of input.localities) {
    const key = `${l.provinceId}:${l.search}`;
    collisionsBySearch.set(key, [...(collisionsBySearch.get(key) ?? []), l]);
  }
  const searchCollisions = [...collisionsBySearch.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({
      provinceId: g[0].provinceId,
      search: g[0].search,
      ids: g.map((x) => x.id).sort(),
    }))
    .sort((a, b) =>
      `${a.provinceId}:${a.search}`.localeCompare(
        `${b.provinceId}:${b.search}`,
      ),
    );
  const reviews = new Map<string, VerifiedRef[]>();
  for (const ref of input.verifiedRefs)
    reviews.set(ref.localityId, [...(reviews.get(ref.localityId) ?? []), ref]);

  const decisions = input.localities
    .map((l) => {
      const province = l.provinceIso
        ? sourceProvinceByIso.get(l.provinceIso)
        : undefined;
      const georefRows = province
        ? (sourceByProvinceName.get(`${province.id}:${createSearch(l.name)}`) ??
          [])
        : [];
      const candidates: LocalityCandidate[] = georefRows
        .map((g) => ({
          georefId: g.id,
          name: g.nombre,
          category: g.categoria,
          censusId: g.localidad_censal?.id ?? null,
          georefDepartmentId: g.departamento.id,
          departmentId: departmentBySource.get(g.departamento.id)?.id ?? null,
          method:
            g.nombre === l.name
              ? ('PROVINCE_ISO_EXACT_NAME' as const)
              : ('PROVINCE_ISO_NORMALIZED_NAME' as const),
        }))
        .sort((a, b) => a.georefId.localeCompare(b.georefId));
      const legacy = (
        legacyByProvinceName.get(
          `${l.provinceIso}:${normalizeGeoName(l.name)}`,
        ) ?? []
      )
        .map((row) => ({
          sourceId: row.sourceId,
          originalName: row.name,
          postalCode: row.postalCode,
        }))
        .sort((a, b) => a.sourceId - b.sourceId);
      const collisionIds =
        (collisionsBySearch.get(`${l.provinceId}:${l.search}`) ?? []).length > 1
          ? collisionsBySearch
              .get(`${l.provinceId}:${l.search}`)!
              .map((x) => x.id)
              .sort()
          : [];
      const matchingPostal = legacy.some(
        (row) => row.postalCode === l.postalCode && row.postalCode !== null,
      );
      const notes: string[] = [];
      if (!l.name.trim())
        notes.push(
          'EMPTY_LEGACY_NAME: source row has no territorial name; manual data-quality review',
        );
      if (collisionIds.length)
        notes.push(
          'NORMALIZED_SEARCH_COLLISION: do not resolve by search alone',
        );
      if (legacy.length > 1)
        notes.push(
          'LEGACY_SOURCE_ROWS_NOT_PERSISTED: cannot attach a sourceId to the CUID',
        );
      if (legacy.length && !matchingPostal)
        notes.push('LEGACY_POSTAL_DIFFERENCE_OR_ABSENT');
      if (l.provinceIso === 'AR-C')
        notes.push(
          'CABA_MARKET_BARRIO_AS_LOCALITY: Georef entity level requires manual semantic review',
        );
      if (candidates.some((x) => x.category !== 'Localidad simple'))
        notes.push('CENSUS_CATEGORY_NOT_MARKET_IDENTITY');
      if (candidates.length && !matchingPostal)
        notes.push(
          'Georef has no postal code in this capture; name alone is insufficient',
        );
      const verified = reviews.get(l.id) ?? [];
      let resolution: Resolution;
      let approved: VerifiedRef | null = null;
      if (
        !province ||
        verified.length > 1 ||
        (l.departmentId &&
          candidates.length === 1 &&
          candidates[0].departmentId !== l.departmentId)
      ) {
        resolution = 'TERRITORIAL_CONFLICT';
        notes.push('PROVINCE_OR_DEPARTMENT_CONFLICT');
      } else if (verified.length === 1) {
        const ref = verified[0];
        const match = candidates.find((x) => x.georefId === ref.sourceId);
        if (
          !match ||
          !ref.reviewedById ||
          !ref.reviewedAt ||
          !ref.method ||
          !ref.evidence ||
          !ref.reviewedAuthorized ||
          !match.departmentId
        ) {
          resolution = 'TERRITORIAL_CONFLICT';
          notes.push('INVALID_VERIFIED_EVIDENCE_OR_PARENT');
        } else {
          resolution = 'ACCREDITABLE_EVIDENCE';
          approved = ref;
        }
      } else if (candidates.length > 1) resolution = 'MULTIPLE_CANDIDATES';
      else if (candidates.length === 1) resolution = 'CANDIDATE_UNIQUE';
      else if (
        l.provinceIso === 'AR-B' &&
        createSearch(l.name) === 'nordelta'
      ) {
        resolution = 'COMMERCIAL_OWN_POSSIBLE';
        notes.push(
          'GEO-06: Nordelta V1 is absent from Georef locality snapshot; territorial parent not proven',
        );
      } else resolution = 'NO_MATCH';
      const proposed = approved
        ? candidates.find((x) => x.georefId === approved.sourceId)!
        : candidates.length === 1
          ? candidates[0]
          : null;
      return {
        localityId: l.id,
        name: l.name,
        slug: l.slug,
        search: l.search,
        postalCode: l.postalCode,
        provinceId: l.provinceId,
        isoCode: l.provinceIso,
        georefProvinceId: province?.id ?? null,
        currentDepartmentId: l.departmentId,
        proposedDepartmentId: proposed?.departmentId ?? null,
        proposedExternalId: proposed?.georefId ?? null,
        method: approved
          ? `VERIFIED:${approved.method}`
          : (proposed?.method ?? null),
        resolution,
        eligibleForAssignment: resolution === 'ACCREDITABLE_EVIDENCE',
        usage: l.usage,
        priority:
          l.usage.properties + l.usage.developments + l.usage.contracts > 0
            ? ('REFERENCED' as const)
            : l.provinceIso === 'AR-C'
              ? ('CABA' as const)
              : ('STANDARD' as const),
        candidates,
        evidence: {
          legacy,
          legacyPostalMatches: matchingPostal,
          searchCollisionIds: collisionIds,
          verifiedReview: approved
            ? {
                reviewedById: approved.reviewedById!,
                reviewedAt: approved.reviewedAt!,
              }
            : null,
          notes,
        },
      };
    })
    .sort((a, b) => a.localityId.localeCompare(b.localityId));
  const claimantsByExternalId = new Map<string, LocalityDecision[]>();
  for (const decision of decisions) {
    if (decision.candidates.length !== 1) continue;
    const id = decision.candidates[0].georefId;
    claimantsByExternalId.set(id, [
      ...(claimantsByExternalId.get(id) ?? []),
      decision,
    ]);
  }
  for (const [id, claimants] of claimantsByExternalId) {
    if (claimants.length < 2) continue;
    for (const decision of claimants) {
      decision.resolution = 'TERRITORIAL_CONFLICT';
      decision.eligibleForAssignment = false;
      decision.proposedDepartmentId = null;
      decision.proposedExternalId = null;
      decision.method = null;
      decision.evidence.notes.push(
        `ONE_GEOREF_ID_MULTIPLE_VALORAR_LOCALITIES: ${id}; review all CUIDs`,
      );
    }
  }
  return { decisions, searchCollisions };
}
