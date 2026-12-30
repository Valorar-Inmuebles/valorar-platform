import { BadRequestException, Injectable } from '@nestjs/common';
import {
  GEO_CATALOG_LEVELS,
  GeoCatalogLevel,
  GeoCatalogQueryDto,
} from '../dto/geo-catalog-query.dto';
import { GeoCatalogRepository } from '../repositories/geo-catalog.repository';

@Injectable()
export class GeoCatalogService {
  constructor(private readonly repository: GeoCatalogRepository) {}

  level(input: string): GeoCatalogLevel {
    if (!GEO_CATALOG_LEVELS.includes(input as GeoCatalogLevel))
      throw new BadRequestException('Nivel geográfico inválido');
    return input as GeoCatalogLevel;
  }

  list(input: string, query: GeoCatalogQueryDto) {
    return this.repository.list(this.level(input), query);
  }

  options(input: string, parentId: string, q: string) {
    return this.repository.options(this.level(input), parentId, q);
  }

  impact(input: string, id: string) {
    return this.repository.impact(this.level(input), id);
  }
}
