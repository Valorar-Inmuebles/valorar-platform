import { createSearch, createSlug } from '@repo/geo-text';
import { GEOREF_PROVINCE_ISO } from './import-departments.plan';

export type OfficialLocality = {
  id: string;
  nombre: string;
  categoria: string;
  fuente: string;
  provincia: { id: string };
  departamento: { id: string };
  localidad_censal?: { id: string | null };
};
export type ValorarLocality = {
  id: string;
  provinceId: string;
  departmentId: string | null;
  name: string;
  slug: string;
  search: string;
  catalogStatus: string;
};
export type OfficialDepartment = {
  externalId: string;
  id: string;
  provinceId: string;
  isoCode: string;
};
export type OfficialRecord = {
  externalId: string;
  datasetVersion: string;
  id: string;
  correspondences: Array<{
    localityId: string | null;
    status: string;
    relation: string;
    reviewerAuthorized?: boolean;
    reviewedAt?: string | null;
    method?: string | null;
    evidence?: unknown;
  }>;
};
export type UtaLocality = {
  name: string;
  code2020: string;
  department: string;
  province: string;
  municipality: string;
};
export type LocalityAction = {
  source: OfficialLocality;
  departmentId: string | null;
  provinceId: string | null;
  slug: string | null;
  search: string | null;
  existingId: string | null;
  operation: 'INSERT' | 'PROMOTE' | 'SKIP' | 'REVIEW' | 'BLOCKED';
  reason: string;
  externalRecordExists: boolean;
  utaCodes: string[];
};

export function planGeorefLocalities(input: {
  source: OfficialLocality[];
  localities: ValorarLocality[];
  departments: OfficialDepartment[];
  records: OfficialRecord[];
  uta: UtaLocality[];
  datasetVersion: string;
}): { actions: LocalityAction[]; conflicts: string[] } {
  const conflicts: string[] = [];
  if (
    input.source.length !== 4028 ||
    new Set(input.source.map((s) => s.id)).size !== 4028
  )
    conflicts.push('Expected 4028 unique Georef locality IDs');
  const departments = new Map(input.departments.map((d) => [d.externalId, d]));
  if (departments.size !== 529)
    conflicts.push('Expected 529 unique department correspondences');
  const provinceByIso = new Map<string, string>();
  for (const d of input.departments) {
    if (GEOREF_PROVINCE_ISO[d.externalId.slice(0, 2)] !== d.isoCode)
      conflicts.push(`Invalid department province ${d.externalId}`);
    const prev = provinceByIso.get(d.isoCode);
    if (prev && prev !== d.provinceId)
      conflicts.push(`Conflicting province link ${d.isoCode}`);
    provinceByIso.set(d.isoCode, d.provinceId);
  }
  const existingById = new Map(input.localities.map((l) => [l.id, l]));
  const byProvince = new Map<string, ValorarLocality[]>();
  for (const l of input.localities)
    byProvince.set(l.provinceId, [...(byProvince.get(l.provinceId) ?? []), l]);
  const bySourceSearch = new Map<string, OfficialLocality[]>();
  for (const s of input.source) {
    const key = `${s.provincia.id}:${createSearch(s.nombre)}`;
    bySourceSearch.set(key, [...(bySourceSearch.get(key) ?? []), s]);
  }
  const records = new Map<string, OfficialRecord[]>();
  for (const r of input.records)
    records.set(r.externalId, [...(records.get(r.externalId) ?? []), r]);
  const utaByKey = new Map<string, UtaLocality[]>();
  for (const row of input.uta) {
    // UTA's CABA commune codes do NOT equal Georef commune IDs. Never infer a parent there.
    if (!/^\d{15}$/.test(row.code2020) || row.code2020.startsWith('02'))
      continue;
    const key = `${row.code2020.slice(0, 5)}:${createSearch(row.name)}`;
    utaByKey.set(key, [...(utaByKey.get(key) ?? []), row]);
  }
  const reservedSlugs = new Map<string, string>();
  for (const l of input.localities)
    reservedSlugs.set(`${l.provinceId}:${l.slug}`, l.id);
  const actions: LocalityAction[] = [];
  for (const s of [...input.source].sort((a, b) => a.id.localeCompare(b.id))) {
    const parent = departments.get(s.departamento?.id);
    const provinceId = parent?.provinceId ?? null;
    const search = createSearch(s.nombre ?? '');
    const slug = createSlug(s.nombre ?? '');
    const sourceRecords = records.get(s.id) ?? [];
    const record = sourceRecords[0];
    const matchingUta = utaByKey.get(`${s.departamento?.id}:${search}`) ?? [];
    const base = {
      source: s,
      departmentId: parent?.id ?? null,
      provinceId,
      slug: slug || null,
      search: search || null,
      existingId: null as string | null,
      externalRecordExists: !!record,
      utaCodes: [...new Set(matchingUta.map((x) => x.code2020))].sort(),
    };
    const action = (
      operation: LocalityAction['operation'],
      reason: string,
      existingId: string | null = null,
    ) => actions.push({ ...base, operation, reason, existingId });
    if (
      !/^\d{8}(\d{2})?$/.test(s.id) ||
      !parent ||
      s.provincia.id !== s.departamento.id.slice(0, 2) ||
      parent.isoCode !== GEOREF_PROVINCE_ISO[s.provincia.id] ||
      !search ||
      !slug ||
      ![
        'Localidad simple',
        'Entidad',
        'Componente de localidad compuesta',
      ].includes(s.categoria)
    ) {
      conflicts.push(`Invalid source identity/parent/category ${s.id}`);
      action('BLOCKED', 'INVALID_SOURCE');
      continue;
    }
    if (
      sourceRecords.length > 1 ||
      sourceRecords.some((r) => r.datasetVersion !== input.datasetVersion) ||
      (record && record.correspondences.length > 1)
    ) {
      conflicts.push(`Conflicting source record/link ${s.id}`);
      action('BLOCKED', 'EXTERNAL_CONFLICT');
      continue;
    }
    if (record?.correspondences.length) {
      const link = record.correspondences[0],
        target = link.localityId ? existingById.get(link.localityId) : null;
      if (
        !target ||
        link.status === 'REJECTED' ||
        link.relation !== 'IDENTITY' ||
        target.provinceId !== provinceId ||
        (target.departmentId !== null && target.departmentId !== parent.id)
      ) {
        conflicts.push(`Linked locality changed or incompatible ${s.id}`);
        action('BLOCKED', 'EXISTING_LINK_CONFLICT');
        continue;
      }
      if (target.catalogStatus === 'LEGACY_PENDING') {
        if (
          link.status === 'VERIFIED' &&
          link.reviewerAuthorized &&
          link.reviewedAt &&
          link.method &&
          link.evidence &&
          target.departmentId === parent.id &&
          !(byProvince.get(provinceId) ?? []).some(
            (l) =>
              l.id !== target.id &&
              l.departmentId === parent.id &&
              l.catalogStatus === 'V2_SELECTABLE' &&
              createSearch(l.name) === createSearch(target.name),
          )
        )
          action('PROMOTE', 'REVIEWED_EXISTING_IDENTITY', target.id);
        else
          action(
            'REVIEW',
            'EXISTING_IDENTITY_PENDING_PARENT_OR_APPROVAL',
            target.id,
          );
        continue;
      }
      if (
        target.catalogStatus !== 'V2_SELECTABLE' ||
        target.departmentId !== parent.id ||
        target.name !== s.nombre ||
        target.slug !== slug
      ) {
        conflicts.push(`Linked selectable locality changed ${s.id}`);
        action('BLOCKED', 'EXISTING_LINK_CONFLICT');
        continue;
      }
      action('SKIP', 'SAME_SOURCE_ID', target.id);
      continue;
    }
    if (record) {
      action('REVIEW', 'SOURCE_RECORD_WITHOUT_LINK');
      continue;
    }
    const market = byProvince.get(provinceId!) ?? [];
    const names = market.filter(
      (l) => createSearch(l.name) === search || l.slug === slug,
    );
    const sourcePeers = bySourceSearch.get(`${s.provincia.id}:${search}`) ?? [];
    if (s.categoria !== 'Localidad simple') {
      action('REVIEW', 'CENSUS_LEVEL_REVIEW');
      continue;
    }
    if (names.length) {
      action('REVIEW', 'LEGACY_OR_SLUG_COLLISION');
      continue;
    }
    if (sourcePeers.length !== 1) {
      action('REVIEW', 'SOURCE_HOMONYM');
      continue;
    }
    const slugKey = `${provinceId}:${slug}`;
    if (reservedSlugs.has(slugKey)) {
      action('REVIEW', 'SLUG_COLLISION');
      continue;
    }
    reservedSlugs.set(slugKey, `source:${s.id}`);
    action('INSERT', 'NEW_OFFICIAL_SIMPLE');
  }
  return { actions, conflicts };
}
