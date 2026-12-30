import {
  enrichLocalities,
  type BaseDecision,
  type OfficialPlace,
} from './enrich-localities.plan';

const place = (
  id: string,
  nombre: string,
  categoria = 'Paraje',
  department = '06001',
): OfficialPlace => ({
  id,
  nombre,
  categoria,
  provincia: { id: '06' },
  departamento: { id: department },
});
const row = (
  id: string,
  name: string,
  candidates: BaseDecision['candidates'] = [],
): BaseDecision => ({
  localityId: id,
  name,
  isoCode: 'AR-B',
  georefProvinceId: '06',
  resolution: candidates.length ? 'CANDIDATE_UNIQUE' : 'NO_MATCH',
  candidates,
});

describe('GEO-07B.2B source separation', () => {
  it('does not count repeated original locality or census-group ID as a new settlement', () => {
    const original = place('06001010', 'Pueblo', 'Localidad simple');
    const census = place(
      '06001011',
      'Otro',
      'Componente de localidad compuesta',
    );
    const decisions = enrichLocalities({
      decisions: [
        row('v1', 'Pueblo', [
          {
            georefId: original.id,
            georefDepartmentId: '06001',
            departmentId: 'internal-department',
          },
        ]),
        row('v2', 'Otro'),
      ],
      original: [original],
      census: [census],
      settlements: [original, census],
      departmentIds: new Map([['06001', 'internal-department']]),
    });
    expect(decisions[0].additional).toEqual([]);
    expect(decisions[1].additional).toEqual([
      expect.objectContaining({
        dataset: 'CENSUS_LOCALITY',
        externalId: '06001011',
      }),
    ]);
    expect(decisions.every((x) => !x.eligibleForAssignment)).toBe(true);
  });

  it('keeps a new paraje as discovery, with official parent but no inferred identity', () => {
    const [decision] = enrichLocalities({
      decisions: [row('v1', 'Tres Pozos')],
      original: [],
      census: [],
      settlements: [place('06001A77', 'Tres Pozos')],
      departmentIds: new Map(),
    });
    expect(decision.after).toBe('NEW_SETTLEMENT_DISCOVERY');
    expect(decision.additional).toEqual([
      expect.objectContaining({
        dataset: 'SETTLEMENT',
        georefDepartmentId: '06001',
        departmentId: null,
      }),
    ]);
    expect(decision.eligibleForAssignment).toBe(false);
  });

  it('aborts on a reused official ID with a contradictory parent', () => {
    expect(() =>
      enrichLocalities({
        decisions: [],
        original: [place('06001010', 'A', 'Entidad')],
        census: [],
        settlements: [place('06001010', 'A', 'Entidad', '06002')],
        departmentIds: new Map(),
      }),
    ).toThrow('conflicting territory');
  });
});
