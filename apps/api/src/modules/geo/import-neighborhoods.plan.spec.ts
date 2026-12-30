import {
  planNeighborhoods,
  type PilotNeighborhood,
} from './import-neighborhoods.plan';

const row: PilotNeighborhood = {
  name: 'Las Tunas',
  province: 'Buenos Aires',
  department: 'Tigre',
  locality: 'General Pacheco',
  parentUtaCode: '068050805010006',
  source: 'OSM',
  objectType: 'NODE',
  externalId: '8893834912',
  datasetVersion: 'sha256:snapshot',
  sourceReference: 'https://www.openstreetmap.org/node/8893834912',
  license: 'ODbL-1.0',
  evidence: { municipality: 'Tigre' },
};
const parent = {
  id: 'uta-id',
  name: row.locality,
  department: row.department,
  province: row.province,
  utaCode: row.parentUtaCode,
  catalogStatus: 'V2_SELECTABLE',
};
const base = {
  rows: [row],
  parents: [parent],
  neighborhoods: [],
  externals: [],
};

describe('pilot neighborhood plan', () => {
  it('inserts only under the accredited UTA ID', () => {
    expect(planNeighborhoods(base)[0]).toMatchObject({
      operation: 'INSERT',
      parentId: 'uta-id',
    });
    expect(
      planNeighborhoods({
        ...base,
        parents: [
          { ...parent, id: 'legacy-id', catalogStatus: 'LEGACY_PENDING' },
        ],
      })[0],
    ).toMatchObject({ operation: 'QUARANTINE', reason: 'UNACCREDITED_PARENT' });
  });

  it('rejects a source parent code that resolves to another internal locality ID', () => {
    expect(
      planNeighborhoods({
        ...base,
        rows: [{ ...row, parentLocalityId: 'different-id' }],
      })[0],
    ).toMatchObject({ operation: 'QUARANTINE', reason: 'UNACCREDITED_PARENT' });
    expect(
      planNeighborhoods({
        ...base,
        rows: [{ ...row, parentLocalityId: parent.id }],
      })[0],
    ).toMatchObject({ operation: 'INSERT', parentId: parent.id });
  });

  it('never adopts a name collision without the matching external identity', () => {
    const neighborhoods = [
      { id: 'n1', localityId: parent.id, name: 'Las Túnas', slug: 'las-tunas' },
    ];
    expect(planNeighborhoods({ ...base, neighborhoods })[0]).toMatchObject({
      operation: 'QUARANTINE',
      reason: 'NAME_CONFLICT_REQUIRES_REVIEW',
    });
    const externals = [
      {
        id: 'e1',
        source: row.source,
        objectType: row.objectType,
        externalId: row.externalId,
        datasetVersion: row.datasetVersion,
        targets: [
          { neighborhoodId: 'n1', relation: 'IDENTITY', status: 'PENDING' },
        ],
      },
    ];
    expect(
      planNeighborhoods({ ...base, neighborhoods, externals })[0],
    ).toMatchObject({ operation: 'SKIP', parentId: 'uta-id' });
    expect(
      planNeighborhoods({
        ...base,
        neighborhoods,
        externals: [
          {
            ...externals[0],
            targets: [{ ...externals[0].targets[0], neighborhoodId: 'other' }],
          },
        ],
      })[0],
    ).toMatchObject({
      operation: 'QUARANTINE',
      reason: 'EXTERNAL_ID_CONFLICT',
    });
  });

  it('quarantines duplicate source identities and a locality masquerading as a neighborhood', () => {
    expect(
      planNeighborhoods({ ...base, rows: [row, row] }).map((a) => a.operation),
    ).toEqual(['INSERT', 'QUARANTINE']);
    expect(
      planNeighborhoods({
        ...base,
        rows: [row, { ...row, source: 'OTHER', externalId: 'other' }],
      })[1],
    ).toMatchObject({
      operation: 'QUARANTINE',
      reason: 'DUPLICATE_NAME_IN_BATCH',
    });
    expect(
      planNeighborhoods({ ...base, rows: [{ ...row, name: row.locality }] })[0],
    ).toMatchObject({
      operation: 'QUARANTINE',
      reason: 'LOCALITY_NOT_NEIGHBORHOOD',
    });
  });
});
