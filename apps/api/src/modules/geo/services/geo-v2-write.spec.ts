import { PropertyGeoService } from '../../property/services/property-geo.service';
import { DevelopmentGeoService } from '../../development/services/development-geo.service';
import { GeoRepository } from '../repositories/geo.repository';

jest.mock('../repositories/geo.repository', () => ({
  GeoRepository: class {},
}));

describe.each([PropertyGeoService, DevelopmentGeoService])(
  '%s V2 geo writes',
  (Service) => {
    const repo = {
      findProvinceById: jest.fn(),
      findLocalityById: jest.fn(),
      findDepartmentById: jest.fn(),
      findCountryById: jest.fn(),
      findNeighborhoodById: jest.fn(),
      findSubNeighborhoodById: jest.fn(),
    };
    const legacy = { city: 'Histórica', country: 'AR' };
    const input = {
      countryId: 'ar',
      provinceId: 'ba',
      departmentId: 'lanus',
      localityId: 'lanus-este',
    };
    beforeEach(() => {
      jest.clearAllMocks();
      repo.findNeighborhoodById.mockReset();
      repo.findNeighborhoodById.mockResolvedValue(null);
      repo.findSubNeighborhoodById.mockResolvedValue(null);
      repo.findProvinceById.mockResolvedValue({
        id: 'ba',
        name: 'Buenos Aires',
        countryId: 'ar',
      });
      repo.findLocalityById.mockResolvedValue({
        id: 'lanus-este',
        name: 'LANUS ESTE',
        provinceId: 'ba',
        departmentId: 'lanus',
        catalogStatus: 'V2_SELECTABLE',
        postalCode: null,
      });
      repo.findDepartmentById.mockResolvedValue({
        id: 'lanus',
        provinceId: 'ba',
        isActive: true,
      });
      repo.findCountryById.mockResolvedValue({ id: 'ar', iso2: 'AR' });
    });
    const resolve = (
      geo: {
        countryId?: string;
        provinceId?: string;
        departmentId?: string;
        localityId?: string;
        neighborhoodId?: string;
        subNeighborhoodId?: string;
      } = input,
    ) =>
      new Service(repo as unknown as GeoRepository).resolveForWrite(
        geo,
        legacy,
      );

    it('persists the accredited locality and its canonical names', async () => {
      expect(await resolve()).toMatchObject({
        countryId: 'ar',
        provinceId: 'ba',
        localityId: 'lanus-este',
        city: 'LANUS ESTE',
      });
    });
    it('never substitutes a locality postal code for a manual property/development value', async () => {
      repo.findLocalityById.mockResolvedValue({
        id: 'lanus-este',
        name: 'LANUS ESTE',
        provinceId: 'ba',
        departmentId: 'lanus',
        catalogStatus: 'V2_SELECTABLE',
        postalCode: '1824',
      });
      expect((await resolve()).postalCode).toBeUndefined();
      const service = new Service(repo as unknown as GeoRepository);
      expect(
        (
          await service.resolveForWrite(input, {
            ...legacy,
            postalCode: 'B1824ABC',
          })
        ).postalCode,
      ).toBe('B1824ABC');
      expect(
        (await service.resolveForWrite(input, { ...legacy, postalCode: null }))
          .postalCode,
      ).toBeNull();
    });
    it('resolves an approved commercial zone under its exact V2 locality and rejects another parent', async () => {
      repo.findNeighborhoodById.mockResolvedValue({
        id: 'commercial-zone',
        localityId: 'lanus-este',
        name: 'Zona comercial',
      });
      await expect(
        resolve({ ...input, neighborhoodId: 'commercial-zone' }),
      ).resolves.toMatchObject({
        localityId: 'lanus-este',
        neighborhoodId: 'commercial-zone',
        neighborhood: 'Zona comercial',
      });
      repo.findNeighborhoodById.mockResolvedValue({
        id: 'commercial-zone',
        localityId: 'other-locality',
        name: 'Zona comercial',
      });
      await expect(
        resolve({ ...input, neighborhoodId: 'commercial-zone' }),
      ).rejects.toThrow('selected locality');
    });
    it('accepts only active subneighborhoods under the selected active zone', async () => {
      repo.findNeighborhoodById.mockResolvedValue({
        id: 'zone',
        localityId: 'lanus-este',
        name: 'Zona',
        isActive: true,
      });
      repo.findSubNeighborhoodById.mockResolvedValue({
        id: 'sector',
        neighborhoodId: 'zone',
        isActive: true,
      });
      await expect(
        resolve({
          ...input,
          neighborhoodId: 'zone',
          subNeighborhoodId: 'sector',
        }),
      ).resolves.toMatchObject({ subNeighborhoodId: 'sector' });
      repo.findSubNeighborhoodById.mockResolvedValue({
        id: 'sector',
        neighborhoodId: 'other-zone',
        isActive: true,
      });
      await expect(
        resolve({
          ...input,
          neighborhoodId: 'zone',
          subNeighborhoodId: 'sector',
        }),
      ).rejects.toThrow('incompatible');
      repo.findSubNeighborhoodById.mockResolvedValue({
        id: 'sector',
        neighborhoodId: 'zone',
        isActive: false,
      });
      await expect(
        resolve({
          ...input,
          neighborhoodId: 'zone',
          subNeighborhoodId: 'sector',
        }),
      ).rejects.toThrow('inactivo');
    });
    it('rejects inactive V2 places for new geographic writes', async () => {
      repo.findLocalityById.mockResolvedValue({
        id: 'lanus-este',
        provinceId: 'ba',
        departmentId: 'lanus',
        catalogStatus: 'V2_SELECTABLE',
        isActive: false,
      });
      await expect(resolve()).rejects.toThrow('localityId');
      repo.findLocalityById.mockResolvedValue({
        id: 'lanus-este',
        provinceId: 'ba',
        departmentId: 'lanus',
        catalogStatus: 'V2_SELECTABLE',
        isActive: true,
        name: 'Lanús Este',
      });
      repo.findNeighborhoodById.mockResolvedValue({
        id: 'zona',
        localityId: 'lanus-este',
        isActive: false,
      });
      await expect(
        resolve({ ...input, neighborhoodId: 'zona' }),
      ).rejects.toThrow('neighborhoodId');
    });
    it('refuses V1 selections and mismatched parents even with a plausible name', async () => {
      repo.findLocalityById.mockResolvedValueOnce({
        id: 'lanus-este',
        name: 'LANUS ESTE',
        provinceId: 'ba',
        departmentId: null,
        catalogStatus: 'LEGACY_PENDING',
      });
      await expect(resolve()).rejects.toThrow('selectable V2');
      await expect(
        resolve({ ...input, departmentId: 'tigre' }),
      ).rejects.toThrow('selected department');
      await expect(resolve({ ...input, countryId: 'other' })).rejects.toThrow(
        'selected province',
      );
    });
    it('retains an untouched historical textual location', async () => {
      expect(
        await resolve({
          countryId: undefined,
          provinceId: undefined,
          departmentId: undefined,
          localityId: undefined,
        }),
      ).toMatchObject({ city: 'Histórica', localityId: null });
    });
  },
);
