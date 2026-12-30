import type { ImportLocalidadRow } from '../../../prisma/seed-utils/parse-geo-import-sql';
import {
  GEOREF_PROVINCE_ISO,
  type GeorefProvince,
} from './import-departments.plan';
import {
  reconcileLocalities,
  type CurrentLocality,
  type SourceLocality,
  type VerifiedRef,
} from './reconcile-localities.plan';

function fixture() {
  const sourceProvinces: GeorefProvince[] = Object.entries(GEOREF_PROVINCE_ISO)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, iso_id]) => ({
      id,
      iso_id,
      nombre: `Province ${id}`,
      categoria: id === '02' ? 'Ciudad Autónoma' : 'Provincia',
      fuente: 'IGN',
    }));
  const localities: CurrentLocality[] = sourceProvinces.map((p) => ({
    id: `valorar-${p.id}`,
    name:
      p.id === '02' ? 'Palermo' : p.id === '06' ? 'Nordelta' : `Other ${p.id}`,
    slug: `slug-${p.id}`,
    search: p.id === '02' ? 'palermo' : `other${p.id}`,
    postalCode: '1000',
    provinceId: `province-${p.id}`,
    provinceIso: p.iso_id,
    departmentId: null,
    usage: { properties: 0, developments: 0, contracts: 0 },
  }));
  const departments = Array.from({ length: 529 }, (_, i) => ({
    sourceId: `${sourceProvinces[i % 24].id}${String(i).padStart(3, '0')}`,
    id: `department-${i}`,
    provinceId: `province-${sourceProvinces[i % 24].id}`,
  }));
  const sourceLocalities: SourceLocality[] = Array.from(
    { length: 4028 },
    (_, i) => {
      const dep = departments[i % 529];
      return {
        id: `official-${i}`,
        nombre: i === 0 ? 'Palermo' : `Official ${i}`,
        categoria: 'Entidad',
        fuente: 'INDEC',
        provincia: { id: dep.sourceId.slice(0, 2) },
        departamento: { id: dep.sourceId },
      };
    },
  );
  return {
    localities,
    sourceProvinces,
    sourceLocalities,
    departments,
    legacyRows: [] as ImportLocalidadRow[],
    legacyProvinceIsoByKey: new Map<string, string>(),
    verifiedRefs: [] as VerifiedRef[],
  };
}

describe('locality reconciliation is evidence-gated', () => {
  it('keeps a unique exact CABA name pending and Nordelta as possible commercial locality', () => {
    const input = fixture();
    const result = reconcileLocalities(input);
    const palermo = result.decisions.find((x) => x.name === 'Palermo')!;
    expect(palermo.resolution).toBe('CANDIDATE_UNIQUE');
    expect(palermo.eligibleForAssignment).toBe(false);
    expect(palermo.proposedDepartmentId).toBe('department-0');
    expect(palermo.evidence.notes).toContain(
      'CABA_MARKET_BARRIO_AS_LOCALITY: Georef entity level requires manual semantic review',
    );
    expect(
      result.decisions.find((x) => x.name === 'Nordelta')?.resolution,
    ).toBe('COMMERCIAL_OWN_POSSIBLE');
  });

  it('never chooses between duplicate source names or colliding Valorar search keys', () => {
    const input = fixture();
    input.sourceLocalities[24].nombre = 'Palermo';
    input.localities.push({
      ...input.localities[0],
      id: 'another-palermo',
      name: 'Palérmo',
    });
    const result = reconcileLocalities(input);
    const palermo = result.decisions.find((x) => x.name === 'Palermo')!;
    expect(palermo.resolution).toBe('MULTIPLE_CANDIDATES');
    expect(palermo.proposedExternalId).toBeNull();
    expect(palermo.eligibleForAssignment).toBe(false);
    expect(result.searchCollisions).toHaveLength(1);
  });

  it('flags two Valorar CUIDs claiming one official ID as an identity conflict', () => {
    const input = fixture();
    input.localities.push({
      ...input.localities[0],
      id: 'second-market-locality',
      name: 'Palérmo',
    });
    const claims = reconcileLocalities(input).decisions.filter(
      (x) => x.isoCode === 'AR-C',
    );
    expect(claims).toHaveLength(2);
    expect(
      claims.every(
        (x) =>
          x.resolution === 'TERRITORIAL_CONFLICT' &&
          x.proposedDepartmentId === null &&
          !x.eligibleForAssignment,
      ),
    ).toBe(true);
  });

  it('retains blank legacy source evidence without inventing a Georef match', () => {
    const input = fixture();
    input.localities[1].name = '';
    input.legacyProvinceIsoByKey.set('B', 'AR-B');
    input.legacyRows = [
      {
        sourceId: 42,
        active: true,
        provinceKey: 'B',
        name: '',
        postalCode: '1000',
      },
    ];
    const decision = reconcileLocalities(input).decisions.find(
      (x) => x.localityId === 'valorar-06',
    )!;
    expect(decision.resolution).toBe('NO_MATCH');
    expect(decision.evidence.legacy).toEqual([
      { sourceId: 42, originalName: '', postalCode: '1000' },
    ]);
    expect(decision.evidence.notes).toEqual(
      expect.arrayContaining([expect.stringContaining('EMPTY_LEGACY_NAME')]),
    );
  });

  it('only proposes an assignment from an authorized pre-existing verified reference', () => {
    const input = fixture();
    const ref = {
      localityId: 'valorar-02',
      sourceId: 'official-0',
      reviewedById: 'global-admin',
      reviewedAt: '2026-12-17T00:00:00Z',
      method: 'OFFICIAL_CROSS_REFERENCE',
      evidence: { reference: 'registry' },
      reviewedAuthorized: true,
    };
    input.verifiedRefs = [ref];
    const verified = reconcileLocalities(input).decisions.find(
      (x) => x.name === 'Palermo',
    )!;
    expect(verified.resolution).toBe('ACCREDITABLE_EVIDENCE');
    expect(verified.eligibleForAssignment).toBe(true);
    input.verifiedRefs = [{ ...ref, reviewedAuthorized: false }];
    expect(
      reconcileLocalities(input).decisions.find((x) => x.name === 'Palermo')
        ?.resolution,
    ).toBe('TERRITORIAL_CONFLICT');
    input.verifiedRefs = [];
    input.localities[0].departmentId = 'different-province-department';
    expect(
      reconcileLocalities(input).decisions.find((x) => x.name === 'Palermo')
        ?.resolution,
    ).toBe('TERRITORIAL_CONFLICT');
  });
});
