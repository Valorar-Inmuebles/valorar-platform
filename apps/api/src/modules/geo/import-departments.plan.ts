import { createSearch, createSlug } from '@repo/geo-text';
import type {
  DepartmentKind,
  GeoCorrespondenceStatus,
} from '../../../generated/prisma/client';

// Georef province ID -> official ISO 3166-2 ID. Never infer identity from a name.
export const GEOREF_PROVINCE_ISO: Readonly<Record<string, string>> = {
  '02': 'AR-C',
  '06': 'AR-B',
  '10': 'AR-K',
  '14': 'AR-X',
  '18': 'AR-W',
  '22': 'AR-H',
  '26': 'AR-U',
  '30': 'AR-E',
  '34': 'AR-P',
  '38': 'AR-Y',
  '42': 'AR-L',
  '46': 'AR-F',
  '50': 'AR-M',
  '54': 'AR-N',
  '58': 'AR-Q',
  '62': 'AR-R',
  '66': 'AR-A',
  '70': 'AR-J',
  '74': 'AR-D',
  '78': 'AR-Z',
  '82': 'AR-S',
  '86': 'AR-G',
  '90': 'AR-T',
  '94': 'AR-V',
};

export type GeorefProvince = {
  id: string;
  iso_id: string;
  nombre: string;
  categoria: string;
  fuente: string;
};
export type GeorefDepartment = {
  id: string;
  nombre: string;
  nombre_completo: string;
  categoria: string;
  fuente: string;
  provincia: { id: string; nombre: string };
};
export type CatalogProvince = {
  id: string;
  countryId: string;
  isoCode: string | null;
  name: string;
};
export type CatalogDepartment = {
  id: string;
  provinceId: string;
  name: string;
  slug: string;
  search: string;
  kind: DepartmentKind;
};
export type ExternalRecord = {
  id: string;
  objectType: string;
  externalId: string;
  datasetVersion: string;
  correspondences: Array<{
    provinceId: string | null;
    departmentId: string | null;
    status: GeoCorrespondenceStatus;
  }>;
};

export type DepartmentAction = {
  source: GeorefDepartment;
  provinceId: string;
  kind: DepartmentKind;
  slug: string;
  search: string;
  existingId: string | null;
  operation: 'insert' | 'update' | 'skip';
};
export type ProvinceAction = {
  source: GeorefProvince;
  provinceId: string;
  externalExists: boolean;
  linkExists: boolean;
};
export type DepartmentPlan = {
  provinces: ProvinceAction[];
  departments: DepartmentAction[];
  conflicts: string[];
  perProvince: Array<{
    georefId: string;
    isoCode: string;
    name: string;
    valorarId: string;
    valorarName: string;
    count: number;
  }>;
};

function kindOf(category: string): DepartmentKind | null {
  switch (category) {
    case 'Departamento':
      return 'DEPARTMENT';
    case 'Partido':
      return 'PARTIDO';
    case 'Comuna':
      return 'COMMUNE';
    default:
      return null;
  }
}

export function planGeorefDepartments(input: {
  sourceProvinces: GeorefProvince[];
  sourceDepartments: GeorefDepartment[];
  countryId: string;
  provinces: CatalogProvince[];
  departments: CatalogDepartment[];
  externalRecords: ExternalRecord[];
  datasetVersion: string;
}): DepartmentPlan {
  const conflicts: string[] = [];
  const provinces: ProvinceAction[] = [];
  const departments: DepartmentAction[] = [];
  const byIso = new Map<string, CatalogProvince[]>();
  for (const province of input.provinces) {
    const key = province.isoCode ?? '';
    byIso.set(key, [...(byIso.get(key) ?? []), province]);
  }
  const seenSourceProvinces = new Set<string>();
  const provinceByGeorefId = new Map<string, ProvinceAction>();
  const records = new Map<string, ExternalRecord[]>();
  for (const record of input.externalRecords) {
    const key = `${record.objectType}:${record.externalId}`;
    records.set(key, [...(records.get(key) ?? []), record]);
  }
  if (input.sourceProvinces.length !== 24 || input.provinces.length !== 24) {
    conflicts.push(
      'Expected exactly 24 Georef provinces and 24 Valorar provinces.',
    );
  }
  for (const source of input.sourceProvinces) {
    if (seenSourceProvinces.has(source.id))
      conflicts.push(`Duplicate Georef province ID ${source.id}`);
    seenSourceProvinces.add(source.id);
    const expected = GEOREF_PROVINCE_ISO[source.id];
    if (
      !expected ||
      source.iso_id !== expected ||
      source.fuente !== 'IGN' ||
      (source.id === '02' && source.categoria !== 'Ciudad Autónoma') ||
      (source.id !== '02' && source.categoria !== 'Provincia')
    ) {
      conflicts.push(
        `Unexpected official identity/category for Georef province ${source.id}`,
      );
      continue;
    }
    const matches = (byIso.get(expected) ?? []).filter(
      (p) => p.countryId === input.countryId,
    );
    if (matches.length !== 1) {
      conflicts.push(
        `Unresolved/ambiguous Valorar province for Georef ${source.id} (${expected}): ${matches.length}`,
      );
      continue;
    }
    const existing = records.get(`PROVINCE:${source.id}`) ?? [];
    if (
      existing.length > 1 ||
      existing.some((r) => r.datasetVersion !== input.datasetVersion)
    ) {
      conflicts.push(
        `Multiple snapshot versions for Georef province ${source.id}; manual review required`,
      );
      continue;
    }
    const links = existing[0]?.correspondences ?? [];
    if (
      links.some(
        (l) =>
          l.provinceId !== matches[0].id ||
          l.departmentId !== null ||
          l.status === 'REJECTED',
      ) ||
      links.length > 1
    ) {
      conflicts.push(
        `Conflicting province correspondence for Georef ${source.id}`,
      );
      continue;
    }
    const action = {
      source,
      provinceId: matches[0].id,
      externalExists: existing.length === 1,
      linkExists: links.length === 1,
    };
    provinces.push(action);
    provinceByGeorefId.set(source.id, action);
  }
  const seenDepartments = new Set<string>();
  const occupiedSlugs = new Map(
    input.departments.map((d) => [`${d.provinceId}:${d.slug}`, d.id]),
  );
  const existingById = new Map(input.departments.map((d) => [d.id, d]));
  for (const source of input.sourceDepartments) {
    if (
      typeof source.id !== 'string' ||
      !/^\d{5}$/.test(source.id) ||
      typeof source.provincia?.id !== 'string'
    ) {
      conflicts.push(
        `Invalid Georef department/parent ID: ${String(source.id)}`,
      );
      continue;
    }
    if (seenDepartments.has(source.id))
      conflicts.push(`Duplicate Georef department ID ${source.id}`);
    seenDepartments.add(source.id);
    const parent = provinceByGeorefId.get(source.provincia?.id);
    if (
      !parent ||
      !source.id.startsWith(source.provincia.id) ||
      source.provincia.nombre !== parent.source.nombre
    ) {
      conflicts.push(
        `Unresolved/incompatible province for Georef department ${source.id}`,
      );
      continue;
    }
    const kind = kindOf(source.categoria);
    if (
      !kind ||
      !source.nombre?.trim() ||
      source.fuente !== 'IGN' ||
      (source.provincia.id === '02' ? kind !== 'COMMUNE' : kind === 'COMMUNE')
    ) {
      conflicts.push(
        `Unexpected department category/name/source for Georef ${source.id}`,
      );
      continue;
    }
    const slug = createSlug(source.nombre);
    const search = createSearch(source.nombre);
    if (!slug || !search) {
      conflicts.push(`Empty slug/search for Georef ${source.id}`);
      continue;
    }
    const existing = records.get(`DEPARTMENT:${source.id}`) ?? [];
    if (
      existing.length > 1 ||
      existing.some((r) => r.datasetVersion !== input.datasetVersion)
    ) {
      conflicts.push(
        `Multiple snapshot versions for Georef department ${source.id}`,
      );
      continue;
    }
    const links = existing[0]?.correspondences ?? [];
    if (
      links.length > 1 ||
      links.some(
        (l) =>
          !l.departmentId || l.provinceId !== null || l.status === 'REJECTED',
      )
    ) {
      conflicts.push(
        `Ambiguous/rejected department correspondence for Georef ${source.id}`,
      );
      continue;
    }
    const target = links.length
      ? existingById.get(links[0].departmentId!)
      : undefined;
    if (links.length && (!target || target.provinceId !== parent.provinceId)) {
      conflicts.push(`Department parent mismatch for Georef ${source.id}`);
      continue;
    }
    if (existing.length && !links.length) {
      conflicts.push(
        `Unlinked external department ${source.id}; manual review required`,
      );
      continue;
    }
    const slugKey = `${parent.provinceId}:${slug}`;
    const occupyingId = occupiedSlugs.get(slugKey);
    if (occupyingId && occupyingId !== (target?.id ?? `new:${source.id}`)) {
      conflicts.push(`Slug collision ${slugKey} for Georef ${source.id}`);
      continue;
    }
    occupiedSlugs.set(slugKey, target?.id ?? `new:${source.id}`);
    const changed =
      target &&
      (target.name !== source.nombre ||
        target.kind !== kind ||
        target.search !== search);
    departments.push({
      source,
      provinceId: parent.provinceId,
      kind,
      slug: target?.slug ?? slug,
      search,
      existingId: target?.id ?? null,
      operation: target ? (changed ? 'update' : 'skip') : 'insert',
    });
  }
  if (input.sourceDepartments.length !== 529 || seenDepartments.size !== 529) {
    conflicts.push(
      `Expected 529 distinct Georef departments; got ${input.sourceDepartments.length} rows / ${seenDepartments.size} IDs`,
    );
  }
  const perProvince = provinces
    .map((p) => ({
      georefId: p.source.id,
      isoCode: p.source.iso_id,
      name: p.source.nombre,
      valorarId: p.provinceId,
      valorarName: input.provinces.find((x) => x.id === p.provinceId)!.name,
      count: departments.filter((d) => d.source.provincia.id === p.source.id)
        .length,
    }))
    .sort((a, b) => a.georefId.localeCompare(b.georefId));
  return { provinces, departments, conflicts, perProvince };
}
