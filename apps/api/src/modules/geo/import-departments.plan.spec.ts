import {
  GEOREF_PROVINCE_ISO,
  planGeorefDepartments,
  type CatalogDepartment,
  type ExternalRecord,
  type GeorefDepartment,
  type GeorefProvince,
} from './import-departments.plan';

function fixture() {
  const sourceProvinces: GeorefProvince[] = Object.entries(GEOREF_PROVINCE_ISO)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, iso_id]) => ({
      id,
      iso_id,
      nombre:
        id === '02' ? 'Ciudad Autónoma de Buenos Aires' : `Provincia ${id}`,
      categoria: id === '02' ? 'Ciudad Autónoma' : 'Provincia',
      fuente: 'IGN',
    }));
  const provinces = sourceProvinces.map((source) => ({
    id: `valorar-${source.id}`,
    countryId: 'argentina',
    isoCode: source.iso_id,
    name: source.id === '02' ? 'Capital Federal' : source.nombre,
  }));
  const sourceDepartments: GeorefDepartment[] = Array.from(
    { length: 529 },
    (_, i) => {
      const parent = sourceProvinces[i % 24];
      return {
        id: `${parent.id}${String(i).padStart(3, '0')}`,
        nombre: `División ${i}`,
        nombre_completo: `División ${i}`,
        categoria: parent.id === '02' ? 'Comuna' : 'Departamento',
        fuente: 'IGN',
        provincia: { id: parent.id, nombre: parent.nombre },
      };
    },
  );
  return {
    sourceProvinces,
    sourceDepartments,
    countryId: 'argentina',
    provinces,
    departments: [] as CatalogDepartment[],
    externalRecords: [] as ExternalRecord[],
    datasetVersion: 'sha256:fixture',
  };
}

describe('Georef department plan', () => {
  it('reconciles CABA by official IDs despite a different Valorar name and imports 529 only once', () => {
    const input = fixture();
    const first = planGeorefDepartments(input);
    expect(first.conflicts).toEqual([]);
    expect(first.provinces).toHaveLength(24);
    expect(first.provinces.find((x) => x.source.id === '02')?.provinceId).toBe(
      'valorar-02',
    );
    expect(first.departments).toHaveLength(529);
    expect(first.departments.every((x) => x.operation === 'insert')).toBe(true);
    expect(first.perProvince.reduce((n, x) => n + x.count, 0)).toBe(529);

    input.departments = first.departments.map((d) => ({
      id: `target-${d.source.id}`,
      provinceId: d.provinceId,
      name: d.source.nombre,
      slug: d.slug,
      search: d.search,
      kind: d.kind,
    }));
    input.externalRecords = [
      ...first.provinces.map((p) => ({
        id: `ref-${p.source.id}`,
        objectType: 'PROVINCE',
        externalId: p.source.id,
        datasetVersion: input.datasetVersion,
        correspondences: [
          {
            provinceId: p.provinceId,
            departmentId: null,
            status: 'PENDING' as const,
          },
        ],
      })),
      ...first.departments.map((d) => ({
        id: `ref-${d.source.id}`,
        objectType: 'DEPARTMENT',
        externalId: d.source.id,
        datasetVersion: input.datasetVersion,
        correspondences: [
          {
            provinceId: null,
            departmentId: `target-${d.source.id}`,
            status: 'PENDING' as const,
          },
        ],
      })),
    ];
    const second = planGeorefDepartments(input);
    expect(second.conflicts).toEqual([]);
    expect(second.departments.every((x) => x.operation === 'skip')).toBe(true);
    expect(
      second.provinces.every((x) => x.externalExists && x.linkExists),
    ).toBe(true);
  });

  it('does not infer a province from its name when the official ISO disagrees', () => {
    const input = fixture();
    input.provinces.find((x) => x.isoCode === 'AR-C')!.isoCode = 'AR-B';
    const plan = planGeorefDepartments(input);
    expect(plan.conflicts).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          'Unresolved/ambiguous Valorar province for Georef 02',
        ),
      ]),
    );
  });

  it('rejects duplicate official IDs, slug collisions and incompatible parents', () => {
    const input = fixture();
    input.sourceDepartments[1].id = input.sourceDepartments[0].id;
    input.sourceDepartments[2].nombre = input.sourceDepartments[0].nombre;
    input.sourceDepartments[3].provincia.id = '02';
    const plan = planGeorefDepartments(input);
    expect(plan.conflicts).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Duplicate Georef department ID'),
        expect.stringContaining('Unresolved/incompatible province'),
      ]),
    );
    const sameParent = fixture();
    sameParent.sourceDepartments[24].nombre =
      sameParent.sourceDepartments[0].nombre;
    expect(planGeorefDepartments(sameParent).conflicts).toEqual(
      expect.arrayContaining([expect.stringContaining('Slug collision')]),
    );
  });

  it('refuses to adopt a same-slug department without an official correspondence', () => {
    const input = fixture();
    const source = input.sourceDepartments[0];
    input.departments.push({
      id: 'unlinked',
      provinceId: 'valorar-02',
      name: source.nombre,
      slug: 'division-0',
      search: 'division0',
      kind: 'COMMUNE',
    });
    expect(planGeorefDepartments(input).conflicts).toEqual(
      expect.arrayContaining([expect.stringContaining('Slug collision')]),
    );
  });

  it('blocks rejected or cross-province external correspondences', () => {
    const input = fixture();
    input.externalRecords.push({
      id: 'external-0',
      objectType: 'DEPARTMENT',
      externalId: input.sourceDepartments[0].id,
      datasetVersion: input.datasetVersion,
      correspondences: [
        { provinceId: null, departmentId: 'wrong-target', status: 'REJECTED' },
      ],
    });
    expect(planGeorefDepartments(input).conflicts).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Ambiguous/rejected department correspondence'),
      ]),
    );
  });
});
