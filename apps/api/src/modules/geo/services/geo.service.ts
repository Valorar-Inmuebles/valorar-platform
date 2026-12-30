import { Injectable, NotFoundException } from '@nestjs/common';

import { LocalitySearchResultDto } from '../dto/geo-search.dto';
import { LocalityResponseDto } from '../dto/locality-response.dto';
import { NeighborhoodResponseDto } from '../dto/neighborhood-response.dto';
import { ProvinceResponseDto } from '../dto/province-response.dto';
import { GeoRepository } from '../repositories/geo.repository';

type CacheEntry<T> = {
  expiresAt: number;
  value: T;
};

const PROVINCES_TTL_MS = 5 * 60 * 1000;
const LOCALITIES_TTL_MS = 2 * 60 * 1000;
const NEIGHBORHOODS_TTL_MS = 2 * 60 * 1000;

@Injectable()
export class GeoService {
  private provincesCache: CacheEntry<ProvinceResponseDto[]> | null = null;
  private localitiesCache = new Map<
    string,
    CacheEntry<LocalityResponseDto[]>
  >();
  private neighborhoodsCache = new Map<
    string,
    CacheEntry<NeighborhoodResponseDto[]>
  >();

  constructor(private readonly geoRepository: GeoRepository) {}

  invalidateCache() {
    this.provincesCache = null;
    this.localitiesCache.clear();
    this.neighborhoodsCache.clear();
  }

  async findProvinces(): Promise<ProvinceResponseDto[]> {
    if (this.provincesCache && this.provincesCache.expiresAt > Date.now()) {
      return this.provincesCache.value;
    }

    const provinces = await this.geoRepository.findProvinces();
    const value = provinces.map((province) =>
      ProvinceResponseDto.fromEntity(province),
    );

    this.provincesCache = {
      value,
      expiresAt: Date.now() + PROVINCES_TTL_MS,
    };

    return value;
  }

  async findLocalitiesByProvinceId(
    provinceId: string,
    search?: string,
    limit = 50,
  ): Promise<LocalityResponseDto[]> {
    const province = await this.geoRepository.findProvinceById(provinceId);

    if (!province) {
      throw new NotFoundException(`Province with id "${provinceId}" not found`);
    }

    const cacheKey = `${provinceId}:${search ?? ''}:${limit}`;

    if (!search) {
      const cached = this.localitiesCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
      }
    }

    const localities = await this.geoRepository.findLocalitiesByProvinceId(
      provinceId,
      search,
      limit,
    );

    const value = localities.map((locality) =>
      LocalityResponseDto.fromEntity(locality),
    );

    if (!search) {
      this.localitiesCache.set(cacheKey, {
        value,
        expiresAt: Date.now() + LOCALITIES_TTL_MS,
      });
    }

    return value;
  }

  async searchLocalities(
    query: string,
    provinceId?: string,
    limit = 20,
  ): Promise<LocalitySearchResultDto[]> {
    const localities = await this.geoRepository.searchLocalities({
      search: query,
      provinceId,
      limit,
    });

    return localities.map((locality) => ({
      id: locality.id,
      provinceId: locality.provinceId,
      provinceName: locality.province.name,
      name: locality.name,
      slug: locality.slug,
      postalCode: locality.postalCode,
    }));
  }

  async findV2Departments(provinceId: string) {
    if (!(await this.geoRepository.findProvinceById(provinceId)))
      throw new NotFoundException(`Province with id "${provinceId}" not found`);
    return this.geoRepository.findV2Departments(provinceId);
  }

  async findV2CabaNeighborhoods(provinceId: string) {
    const province = await this.geoRepository.findProvinceById(provinceId);
    if (!province || province.isoCode !== 'AR-C')
      throw new NotFoundException('CABA province not found');
    return this.geoRepository.findV2CabaNeighborhoods(provinceId);
  }

  async findV2Localities(departmentId: string, search?: string, limit = 50) {
    if (!(await this.geoRepository.findDepartmentById(departmentId)))
      throw new NotFoundException(
        `Department with id "${departmentId}" not found`,
      );
    return this.geoRepository.findV2Localities(departmentId, search, limit);
  }

  async findV2LocalityById(id: string) {
    const locality = await this.geoRepository.findV2LocalityById(id);
    if (!locality)
      throw new NotFoundException(
        `Selectable locality with id "${id}" not found`,
      );
    return locality;
  }

  async findV2Neighborhoods(localityId: string, search?: string, limit = 50) {
    await this.findV2LocalityById(localityId);
    return this.geoRepository.findV2Neighborhoods(localityId, search, limit);
  }

  async findV2SubNeighborhoods(
    neighborhoodId: string,
    search?: string,
    limit = 50,
  ) {
    const parent =
      await this.geoRepository.findNeighborhoodById(neighborhoodId);
    if (!parent || parent.isActive === false)
      throw new NotFoundException('Barrio / Zona inexistente o inactivo');
    await this.findV2LocalityById(parent.localityId);
    return this.geoRepository.findV2SubNeighborhoods(
      neighborhoodId,
      search,
      limit,
    );
  }

  async findSubNeighborhoodById(id: string) {
    const item = await this.geoRepository.findSubNeighborhoodById(id);
    if (!item) throw new NotFoundException('Subbarrio inexistente');
    return {
      id: item.id,
      name: item.name,
      neighborhoodId: item.neighborhoodId,
    };
  }

  findCountries() {
    return this.geoRepository
      .findCountries()
      .then((countries) =>
        countries.map(({ id, name, iso2 }) => ({ id, name, iso2 })),
      );
  }

  async findNeighborhoodsByLocalityId(
    localityId: string,
    search?: string,
    limit = 50,
  ): Promise<NeighborhoodResponseDto[]> {
    const locality = await this.geoRepository.findLocalityById(localityId);

    if (!locality) {
      throw new NotFoundException(`Locality with id "${localityId}" not found`);
    }

    const cacheKey = `${localityId}:${search ?? ''}:${limit}`;

    if (!search) {
      const cached = this.neighborhoodsCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
      }
    }

    const neighborhoods =
      await this.geoRepository.findNeighborhoodsByLocalityId(
        localityId,
        search,
        limit,
      );

    const value = neighborhoods.map((neighborhood) =>
      NeighborhoodResponseDto.fromEntity(neighborhood),
    );

    if (!search) {
      this.neighborhoodsCache.set(cacheKey, {
        value,
        expiresAt: Date.now() + NEIGHBORHOODS_TTL_MS,
      });
    }

    return value;
  }
}
