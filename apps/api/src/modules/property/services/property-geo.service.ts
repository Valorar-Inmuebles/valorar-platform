import { BadRequestException, Injectable } from '@nestjs/common';
import { GeoRepository } from '../../geo/repositories/geo.repository';

export type PropertyGeoInput = {
  countryId?: string | null;
  provinceId?: string | null;
  departmentId?: string | null;
  localityId?: string | null;
  neighborhoodId?: string | null;
  subNeighborhoodId?: string | null;
};

export type ResolvedPropertyGeoWrite = {
  countryId: string | null;
  provinceId: string | null;
  localityId: string | null;
  neighborhoodId: string | null;
  subNeighborhoodId: string | null;
  country: string;
  province: string | null;
  city: string;
  neighborhood: string | null;
  postalCode?: string | null;
};

@Injectable()
export class PropertyGeoService {
  constructor(private readonly geoRepository: GeoRepository) {}

  async resolveForWrite(
    input: PropertyGeoInput,
    legacy: {
      country?: string;
      province?: string | null;
      city?: string;
      neighborhood?: string | null;
      postalCode?: string | null;
    },
  ): Promise<ResolvedPropertyGeoWrite> {
    if (
      !input.provinceId &&
      !input.departmentId &&
      !input.localityId &&
      !input.neighborhoodId &&
      !input.subNeighborhoodId
    ) {
      if (!legacy.city?.trim()) {
        throw new BadRequestException(
          'city is required when geo locality is not set',
        );
      }

      return {
        countryId: input.countryId ?? null,
        provinceId: null,
        localityId: null,
        neighborhoodId: null,
        subNeighborhoodId: null,
        country: legacy.country ?? 'AR',
        province: legacy.province ?? null,
        city: legacy.city.trim(),
        neighborhood: legacy.neighborhood ?? null,
        postalCode: legacy.postalCode,
      };
    }

    if (!input.provinceId || !input.localityId) {
      throw new BadRequestException(
        'provinceId and localityId are required when using geo catalog',
      );
    }

    const [province, locality, neighborhood] = await Promise.all([
      this.geoRepository.findProvinceById(input.provinceId),
      this.geoRepository.findLocalityById(input.localityId),
      input.neighborhoodId
        ? this.geoRepository.findNeighborhoodById(input.neighborhoodId)
        : Promise.resolve(null),
    ]);

    if (!province) {
      throw new BadRequestException(
        `Province with id "${input.provinceId}" not found`,
      );
    }

    if (
      !locality ||
      locality.provinceId !== province.id ||
      locality.isActive === false
    ) {
      throw new BadRequestException(
        'localityId must belong to the selected province',
      );
    }
    if (
      locality.catalogStatus !== 'V2_SELECTABLE' ||
      !locality.departmentId ||
      (input.departmentId && input.departmentId !== locality.departmentId)
    ) {
      throw new BadRequestException(
        'localityId must be selectable V2 and belong to the selected department',
      );
    }
    const department = await this.geoRepository.findDepartmentById(
      locality.departmentId,
    );
    if (
      !department ||
      department.provinceId !== province.id ||
      !department.isActive
    ) {
      throw new BadRequestException(
        'Department must be active and belong to the selected province',
      );
    }

    let neighborhoodId: string | null = null;
    let neighborhoodName: string | null = null;

    if (input.neighborhoodId) {
      if (
        !neighborhood ||
        neighborhood.localityId !== locality.id ||
        neighborhood.isActive === false
      ) {
        throw new BadRequestException(
          'neighborhoodId must belong to the selected locality',
        );
      }

      neighborhoodId = neighborhood.id;
      neighborhoodName = neighborhood.name;
    } else if (input.neighborhoodId === null) {
      neighborhoodId = null;
      neighborhoodName = null;
    }

    let subNeighborhoodId: string | null = null;
    if (input.subNeighborhoodId) {
      if (!neighborhoodId)
        throw new BadRequestException('Subbarrio requiere barrio / zona');
      const sub = await this.geoRepository.findSubNeighborhoodById(
        input.subNeighborhoodId,
      );
      if (!sub || !sub.isActive || sub.neighborhoodId !== neighborhoodId)
        throw new BadRequestException(
          'Subbarrio inexistente, inactivo o incompatible',
        );
      subNeighborhoodId = sub.id;
    }

    const country = await this.geoRepository.findCountryById(
      province.countryId,
    );
    if (!country || (input.countryId && input.countryId !== country.id)) {
      throw new BadRequestException(
        'countryId must belong to the selected province',
      );
    }
    const countryIso = country?.iso2 ?? legacy.country ?? 'AR';

    return {
      countryId: input.countryId ?? country?.id ?? null,
      provinceId: province.id,
      localityId: locality.id,
      neighborhoodId,
      subNeighborhoodId,
      country: countryIso,
      province: province.name,
      city: locality.name,
      neighborhood: neighborhoodName,
      postalCode: legacy.postalCode,
    };
  }
}
