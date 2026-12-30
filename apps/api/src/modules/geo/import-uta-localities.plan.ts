import { createSearch, createSlug } from '@repo/geo-text';
import { GEOREF_PROVINCE_ISO } from './import-departments.plan';
import type { ValorarLocality } from './import-localities.plan';

export type UtaRow = {
  name: string;
  code2020: string;
  code2010: string;
  province: string;
  department: string;
  municipality: string;
  latitude: string;
  longitude: string;
};
export type UtaParent = {
  externalId: string;
  id: string;
  provinceId: string;
  isoCode: string;
  provinceName: string;
  departmentName: string;
};
export type UtaRecord = {
  externalId: string;
  datasetVersion: string;
  correspondences: Array<{
    localityId: string | null;
    status: string;
    relation: string;
  }>;
};
export type UtaAction = {
  row: number;
  source: UtaRow;
  operation: 'INSERT' | 'SKIP' | 'QUARANTINE';
  reason: string;
  provinceId: string | null;
  departmentId: string | null;
  departmentCode: string | null;
  slug: string | null;
  existingId: string | null;
};

export function planUtaLocalities(input: {
  rows: UtaRow[];
  parents: UtaParent[];
  localities: ValorarLocality[];
  records: UtaRecord[];
  datasetVersion: string;
}) {
  const conflicts: string[] = [];
  if (input.rows.length !== 13521)
    conflicts.push(`Unexpected UTA count ${input.rows.length}`);
  if (
    input.parents.length !== 529 ||
    new Set(input.parents.map((p) => p.externalId)).size !== 529
  )
    conflicts.push('Missing or duplicated accredited Georef departments');
  const parents = new Map(input.parents.map((p) => [p.externalId, p]));
  const communes = new Map(
    input.parents
      .filter((p) => p.externalId.startsWith('02'))
      .map((p) => [createSearch(p.departmentName), p]),
  );
  const existing = new Map(input.localities.map((l) => [l.id, l]));
  const records = new Map<string, UtaRecord[]>();
  for (const r of input.records)
    records.set(r.externalId, [...(records.get(r.externalId) ?? []), r]);
  const codes = new Map<string, number>();
  const names = new Map<string, number>();
  for (const row of input.rows) {
    codes.set(row.code2020, (codes.get(row.code2020) ?? 0) + 1);
    const key = `${row.code2020.slice(0, 5)}:${createSearch(row.name)}`;
    names.set(key, (names.get(key) ?? 0) + 1);
  }
  const slugs = new Set(
    input.localities.map((l) => `${l.provinceId}:${l.slug}`),
  );
  const v2Names = new Set(
    input.localities
      .filter((l) => l.catalogStatus === 'V2_SELECTABLE' && l.departmentId)
      .map((l) => `${l.departmentId}:${createSearch(l.name)}`),
  );
  const actions: UtaAction[] = [];
  for (const [index, source] of input.rows.entries()) {
    const row = index + 2;
    const code = source.code2020;
    // A code is a settlement identity, not a numeric PK. Reject all anomalous codes.
    let parent = parents.get(code.slice(0, 5));
    let parentRule = 'CODE_AND_LABEL';
    if (
      /^02\d{13}$/.test(code) &&
      /^COMUNA (\d{1,2})$/.test(source.department)
    ) {
      const commune = Number(source.department.slice(7));
      if (
        commune >= 1 &&
        commune <= 15 &&
        code.slice(2, 5) === String(commune).padStart(3, '0') &&
        createSearch(source.municipality) === createSearch(source.department)
      ) {
        parent = communes.get(createSearch(source.department));
        parentRule = 'CABA_COMMUNE_LABEL';
      }
    }
    const slug = `${createSlug(source.name)}-uta-${code}`;
    const base = {
      row,
      source,
      provinceId: parent?.provinceId ?? null,
      departmentId: parent?.id ?? null,
      departmentCode: parent?.externalId ?? null,
      slug: slug || null,
      existingId: null as string | null,
    };
    const add = (
      operation: UtaAction['operation'],
      reason: string,
      existingId: string | null = null,
    ) => actions.push({ ...base, operation, reason, existingId });
    if ((codes.get(code) ?? 0) > 1) {
      add('QUARANTINE', 'DUPLICATE_CODE');
      continue;
    }
    if (!/^\d{15}$/.test(code)) {
      add('QUARANTINE', 'NONSTANDARD_CODE');
      continue;
    }
    if (
      !parent ||
      parent.isoCode !== GEOREF_PROVINCE_ISO[code.slice(0, 2)] ||
      parent.externalId.slice(0, 2) !== code.slice(0, 2)
    ) {
      add('QUARANTINE', 'UNACCREDITED_PARENT');
      continue;
    }
    if (
      createSearch(source.province) !== createSearch(parent.provinceName) &&
      !(
        code.startsWith('02') &&
        createSearch(source.province) === 'ciudaddebuenosaires'
      )
    ) {
      add('QUARANTINE', 'PROVINCE_LABEL_MISMATCH');
      continue;
    }
    if (
      createSearch(source.department) !== createSearch(parent.departmentName) ||
      (parentRule === 'CABA_COMMUNE_LABEL' &&
        !/^COMUNA \d{1,2}$/.test(source.municipality))
    ) {
      add('QUARANTINE', 'DEPARTMENT_LABEL_MISMATCH');
      continue;
    }
    const lat = Number(source.latitude),
      lon = Number(source.longitude);
    if (
      !source.name.trim() ||
      !createSearch(source.name) ||
      !createSlug(source.name) ||
      !source.municipality.trim() ||
      !source.latitude ||
      !source.longitude ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      add('QUARANTINE', 'INVALID_FIELDS');
      continue;
    }
    const match = records.get(code) ?? [];
    if (match.length) {
      const links = match.flatMap((m) => m.correspondences);
      const link = links[0],
        target = link?.localityId ? existing.get(link.localityId) : null;
      if (
        match.length !== 1 ||
        match[0].datasetVersion !== input.datasetVersion ||
        links.length !== 1 ||
        link.relation !== 'IDENTITY' ||
        link.status === 'REJECTED' ||
        !target ||
        target.catalogStatus !== 'V2_SELECTABLE' ||
        target.departmentId !== parent.id ||
        target.provinceId !== parent.provinceId ||
        target.name !== source.name ||
        target.slug !== slug
      ) {
        add('QUARANTINE', 'EXTERNAL_IDENTITY_CONFLICT');
        continue;
      }
      add('SKIP', 'LINKED_IDENTITY', target.id);
      continue;
    }
    const nameKey = `${parent.id}:${createSearch(source.name)}`;
    if (
      (names.get(`${code.slice(0, 5)}:${createSearch(source.name)}`) ?? 0) >
        1 ||
      v2Names.has(nameKey)
    ) {
      add('QUARANTINE', 'AMBIGUOUS_DEPARTMENT_NAME');
      continue;
    }
    const slugKey = `${parent.provinceId}:${slug}`;
    if (slugs.has(slugKey)) {
      add('QUARANTINE', 'SLUG_COLLISION');
      continue;
    }
    slugs.add(slugKey);
    v2Names.add(nameKey);
    add('INSERT', parentRule);
  }
  return { actions, conflicts };
}
