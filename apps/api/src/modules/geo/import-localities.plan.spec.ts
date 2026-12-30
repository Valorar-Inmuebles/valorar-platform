import { GEOREF_PROVINCE_ISO } from './import-departments.plan';
import {
  planGeorefLocalities,
  type OfficialLocality,
  type OfficialRecord,
  type ValorarLocality,
} from './import-localities.plan';

function fixture() {
  const source: OfficialLocality[] = Array.from({ length: 4028 }, (_, i) => ({
    id: `06001${String(i).padStart(5, '0')}`,
    nombre: `Place ${i}`,
    categoria: 'Localidad simple',
    fuente: 'INDEC',
    provincia: { id: '06' },
    departamento: { id: '06001' },
  }));
  const departments = Array.from({ length: 529 }, (_, i) => {
    const code = Object.keys(GEOREF_PROVINCE_ISO)[i % 24];
    return {
      externalId:
        i === 0 ? '06001' : `${code}${String(i + 100).padStart(3, '0')}`,
      id: i === 0 ? 'dep-06001' : `dep-${i}`,
      provinceId: i === 0 ? 'province-06' : `province-${code}`,
      isoCode: i === 0 ? 'AR-B' : GEOREF_PROVINCE_ISO[code],
    };
  });
  const localities: ValorarLocality[] = [
    {
      id: 'legacy-used',
      provinceId: 'province-06',
      departmentId: null,
      name: 'Place 0',
      slug: 'place-0',
      search: 'place0',
      catalogStatus: 'LEGACY_PENDING',
    },
  ];
  return {
    source,
    departments,
    localities,
    records: [] as OfficialRecord[],
    uta: [],
    datasetVersion: 'sha256:test',
  };
}

describe('incremental official locality import', () => {
  it('never equates V1 by name and inserts only unambiguous official simple rows', () => {
    const input = fixture();
    input.source[2].categoria = 'Entidad';
    input.source[3].nombre = 'Place 4';
    const { actions, conflicts } = planGeorefLocalities(input);
    expect(conflicts).toEqual([]);
    expect(
      actions.find((a) => a.source.id === input.source[0].id),
    ).toMatchObject({
      operation: 'REVIEW',
      reason: 'LEGACY_OR_SLUG_COLLISION',
    });
    expect(
      actions.find((a) => a.source.id === input.source[1].id),
    ).toMatchObject({ operation: 'INSERT', reason: 'NEW_OFFICIAL_SIMPLE' });
    expect(
      actions.find((a) => a.source.id === input.source[2].id),
    ).toMatchObject({ operation: 'REVIEW', reason: 'CENSUS_LEVEL_REVIEW' });
    expect(actions.filter((a) => a.reason === 'SOURCE_HOMONYM')).toHaveLength(
      2,
    );
  });

  it('recognizes its own linked V2 row on retry without altering the legacy record', () => {
    const input = fixture();
    const source = input.source[1];
    input.localities.push({
      id: 'new-official',
      provinceId: 'province-06',
      departmentId: 'dep-06001',
      name: source.nombre,
      slug: 'place-1',
      search: 'place1',
      catalogStatus: 'V2_SELECTABLE',
    });
    input.records.push({
      id: 'external',
      externalId: source.id,
      datasetVersion: input.datasetVersion,
      correspondences: [
        { localityId: 'new-official', status: 'PENDING', relation: 'IDENTITY' },
      ],
    });
    const plan = planGeorefLocalities(input);
    expect(plan.actions.find((a) => a.source.id === source.id)).toMatchObject({
      operation: 'SKIP',
      existingId: 'new-official',
    });
    expect(
      plan.actions.find((a) => a.source.id === input.source[0].id)?.operation,
    ).toBe('REVIEW');
  });

  it('keeps a pending V1 link in review and only promotes a globally reviewed, parented CUID', () => {
    const input = fixture();
    input.records.push({
      id: 'external',
      externalId: input.source[0].id,
      datasetVersion: input.datasetVersion,
      correspondences: [
        { localityId: 'legacy-used', status: 'PENDING', relation: 'IDENTITY' },
      ],
    });
    const plan = planGeorefLocalities(input);
    expect(plan.actions[0].operation).toBe('REVIEW');
    input.localities[0].departmentId = 'dep-06001';
    input.records[0].correspondences[0] = {
      localityId: 'legacy-used',
      status: 'VERIFIED',
      relation: 'IDENTITY',
      reviewerAuthorized: true,
      reviewedAt: '2026-12-17T12:00:00Z',
      method: 'REVIEWED_CROSSWALK',
      evidence: { document: 'independent' },
    };
    expect(planGeorefLocalities(input).actions[0]).toMatchObject({
      operation: 'PROMOTE',
      existingId: 'legacy-used',
    });
    input.records[0].correspondences[0].reviewerAuthorized = false;
    expect(planGeorefLocalities(input).actions[0].operation).toBe('REVIEW');
    input.records[0].correspondences[0].reviewerAuthorized = true;
    input.localities[0].departmentId = 'different-department';
    expect(planGeorefLocalities(input).conflicts).toEqual(
      expect.arrayContaining([expect.stringContaining('Linked locality')]),
    );
  });
});
