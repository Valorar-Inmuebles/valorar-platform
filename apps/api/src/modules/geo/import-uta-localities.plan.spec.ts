import { GEOREF_PROVINCE_ISO } from './import-departments.plan';
import {
  planUtaLocalities,
  type UtaParent,
  type UtaRow,
  type UtaRecord,
} from './import-uta-localities.plan';
import type { ValorarLocality } from './import-localities.plan';

function fixture() {
  const parents: UtaParent[] = [
    {
      externalId: '22056',
      id: 'chaco-dep',
      provinceId: 'chaco',
      isoCode: 'AR-H',
      provinceName: 'Chaco',
      departmentName: 'General Donovan',
    },
    {
      externalId: '02098',
      id: 'caba-14',
      provinceId: 'caba',
      isoCode: 'AR-C',
      provinceName: 'Ciudad Autónoma de Buenos Aires',
      departmentName: 'Comuna 14',
    },
  ];
  for (let i = 0; i < 527; i++) {
    const province = Object.keys(GEOREF_PROVINCE_ISO)[i % 24];
    parents.push({
      externalId: `${province}${String(i + 200).padStart(3, '0')}`,
      id: `other-${i}`,
      provinceId: `province-${province}`,
      isoCode: GEOREF_PROVINCE_ISO[province],
      provinceName: 'Other',
      departmentName: 'Other',
    });
  }
  const rows: UtaRow[] = Array.from({ length: 13521 }, (_, i) => ({
    code2020: `22056${String(i).padStart(10, '0')}`,
    code2010: `22056${String(i).padStart(10, '0')}`,
    name: `Settlement ${i}`,
    province: 'CHACO',
    department: 'GENERAL DONOVAN',
    municipality: 'Local government',
    latitude: '-27.1',
    longitude: '-59.2',
  }));
  return {
    rows,
    parents,
    localities: [] as ValorarLocality[],
    records: [] as UtaRecord[],
    datasetVersion: 'sha256:sample',
  };
}

describe('UTA locality import planning', () => {
  it('adds settlements regardless of urban class while preserving legacy identities and differentiating slug', () => {
    const data = fixture();
    data.localities.push({
      id: 'legacy',
      provinceId: 'chaco',
      departmentId: null,
      name: 'Settlement 0',
      slug: 'settlement-0',
      search: 'settlement0',
      catalogStatus: 'LEGACY_PENDING',
    });
    const result = planUtaLocalities(data);
    expect(result.conflicts).toEqual([]);
    expect(result.actions[0]).toMatchObject({
      operation: 'INSERT',
      departmentId: 'chaco-dep',
      slug: 'settlement-0-uta-220560000000000',
    });
    expect(result.actions.filter((a) => a.operation === 'INSERT')).toHaveLength(
      13521,
    );
  });

  it('quarantines both rows of a repeated code without blocking other inserts', () => {
    const data = fixture();
    data.rows[1].code2020 = data.rows[0].code2020;
    data.rows[2].department = 'ANOTHER DEPARTMENT';
    const plan = planUtaLocalities(data);
    expect(plan.actions.slice(0, 3).map((a) => a.reason)).toEqual([
      'DUPLICATE_CODE',
      'DUPLICATE_CODE',
      'DEPARTMENT_LABEL_MISMATCH',
    ]);
    expect(plan.actions[3].operation).toBe('INSERT');
    expect(plan.conflicts).toEqual([]);
  });

  it('links CABA by commune number and name, never by the incompatible UTA department prefix alone', () => {
    const data = fixture();
    data.rows[0] = {
      ...data.rows[0],
      code2020: '020140001010001',
      name: 'PALERMO',
      province: 'CIUDAD DE BUENOS AIRES',
      department: 'COMUNA 14',
      municipality: 'COMUNA 14',
    };
    expect(planUtaLocalities(data).actions[0]).toMatchObject({
      operation: 'INSERT',
      departmentId: 'caba-14',
      reason: 'CABA_COMMUNE_LABEL',
    });
    data.rows[0].department = 'COMUNA 13';
    expect(planUtaLocalities(data).actions[0].operation).toBe('QUARANTINE');
  });

  it('skips only a source-linked V2 row and quarantines an unverified legacy adoption', () => {
    const data = fixture(),
      first = data.rows[0];
    data.localities.push({
      id: 'official',
      provinceId: 'chaco',
      departmentId: 'chaco-dep',
      name: first.name,
      slug: `settlement-0-uta-${first.code2020}`,
      search: 'settlement0',
      catalogStatus: 'V2_SELECTABLE',
    });
    data.records.push({
      externalId: first.code2020,
      datasetVersion: data.datasetVersion,
      correspondences: [
        { localityId: 'official', relation: 'IDENTITY', status: 'PENDING' },
      ],
    });
    expect(planUtaLocalities(data).actions[0].operation).toBe('SKIP');
    data.localities[0].catalogStatus = 'LEGACY_PENDING';
    expect(planUtaLocalities(data).actions[0]).toMatchObject({
      operation: 'QUARANTINE',
      reason: 'EXTERNAL_IDENTITY_CONFLICT',
    });
  });
});
