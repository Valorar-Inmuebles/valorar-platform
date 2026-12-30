import { createSearch } from '@repo/geo-text';

export type BaseDecision = {
  localityId: string;
  name: string;
  isoCode: string | null;
  georefProvinceId: string | null;
  resolution: string;
  candidates: Array<{
    georefId: string;
    georefDepartmentId: string;
    departmentId: string | null;
  }>;
};
export type OfficialPlace = {
  id: string;
  nombre: string;
  categoria: string;
  provincia: { id: string };
  departamento: { id: string };
  localidad_censal?: { id: string | null };
};
export type AdditionalCandidate = {
  dataset: 'CENSUS_LOCALITY' | 'SETTLEMENT';
  externalId: string;
  name: string;
  category: string;
  georefDepartmentId: string;
  departmentId: string | null;
  linkedCensusId: string | null;
  method: 'PROVINCE_NAME_PENDING';
};
export type EnrichedDecision = {
  localityId: string;
  name: string;
  isoCode: string | null;
  before: string;
  additional: AdditionalCandidate[];
  hasDepartmentDisagreement: boolean;
  after:
    | 'EXISTING_CANDIDATE'
    | 'NEW_CENSUS_CANDIDATE'
    | 'NEW_SETTLEMENT_DISCOVERY'
    | 'NO_OFFICIAL_CANDIDATE';
  eligibleForAssignment: false;
};

/** Additional source IDs only: census grouping and settlements are never implicitly market identities. */
export function enrichLocalities(input: {
  decisions: BaseDecision[];
  original: OfficialPlace[];
  census: OfficialPlace[];
  settlements: OfficialPlace[];
  departmentIds: Map<string, string>;
}): EnrichedDecision[] {
  const officialIds = new Set(input.original.map((x) => x.id));
  const officialById = new Map(input.original.map((x) => [x.id, x]));
  const censusById = new Map(input.census.map((x) => [x.id, x]));
  const provinceByIso = new Map(
    input.decisions
      .filter((x) => x.georefProvinceId)
      .map((x) => [x.isoCode, x.georefProvinceId]),
  );
  const addByName = new Map<string, AdditionalCandidate[]>();
  const add = (
    place: OfficialPlace,
    dataset: AdditionalCandidate['dataset'],
  ) => {
    if (officialIds.has(place.id)) {
      const original = officialById.get(place.id)!;
      if (
        original.departamento.id !== place.departamento.id ||
        original.provincia.id !== place.provincia.id
      )
        throw new Error(`Official ID has conflicting territory: ${place.id}`);
      return;
    }
    if (!place.nombre.trim()) return;
    const key = `${place.provincia.id}:${createSearch(place.nombre)}`;
    addByName.set(key, [
      ...(addByName.get(key) ?? []),
      {
        dataset,
        externalId: place.id,
        name: place.nombre,
        category: place.categoria,
        georefDepartmentId: place.departamento.id,
        departmentId: input.departmentIds.get(place.departamento.id) ?? null,
        linkedCensusId:
          dataset === 'SETTLEMENT'
            ? (place.localidad_censal?.id ?? null)
            : null,
        method: 'PROVINCE_NAME_PENDING',
      },
    ]);
  };
  for (const place of input.census) add(place, 'CENSUS_LOCALITY');
  for (const place of input.settlements) {
    // The settlements feed contains the whole original 4,028; skip them by ID.
    if (officialIds.has(place.id)) {
      add(place, 'SETTLEMENT');
      continue;
    }
    // A shared ID is a census grouping, not a second independent settlement candidate.
    if (censusById.has(place.id)) {
      const census = censusById.get(place.id)!;
      if (
        census.departamento.id !== place.departamento.id ||
        census.provincia.id !== place.provincia.id
      )
        throw new Error(
          `Census/settlement ID has conflicting territory: ${place.id}`,
        );
      continue;
    }
    add(place, 'SETTLEMENT');
  }
  return input.decisions.map((x) => {
    const provinceId = provinceByIso.get(x.isoCode);
    const additional = provinceId
      ? (addByName.get(`${provinceId}:${createSearch(x.name)}`) ?? [])
          .filter(
            (y) =>
              y.dataset !== 'SETTLEMENT' ||
              y.category === 'Paraje' ||
              y.category.startsWith('Base Ant'),
          )
          .sort((a, b) =>
            `${a.dataset}:${a.externalId}`.localeCompare(
              `${b.dataset}:${b.externalId}`,
            ),
          )
      : [];
    const after = x.candidates.length
      ? 'EXISTING_CANDIDATE'
      : additional.some((y) => y.dataset === 'CENSUS_LOCALITY')
        ? 'NEW_CENSUS_CANDIDATE'
        : additional.length
          ? 'NEW_SETTLEMENT_DISCOVERY'
          : 'NO_OFFICIAL_CANDIDATE';
    const departments = new Set([
      ...x.candidates.map((c) => c.georefDepartmentId),
      ...additional.map((c) => c.georefDepartmentId),
    ]);
    return {
      localityId: x.localityId,
      name: x.name,
      isoCode: x.isoCode,
      before: x.resolution,
      additional,
      hasDepartmentDisagreement: departments.size > 1,
      after,
      eligibleForAssignment: false,
    };
  });
}
