import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import {
  LocalitySearchResultDto,
  SearchLocalitiesQueryDto,
  SearchLocalitiesQueryDtoForProvince,
  SearchNeighborhoodsQueryDto,
} from '../dto/geo-search.dto';
import { LocalityResponseDto } from '../dto/locality-response.dto';
import { NeighborhoodResponseDto } from '../dto/neighborhood-response.dto';
import { ProvinceResponseDto } from '../dto/province-response.dto';
import { GeoService } from '../services/geo.service';

@ApiTags('Geo')
@Controller('geo')
export class GeoController {
  constructor(private readonly geoService: GeoService) {}

  @Get('v2/countries')
  findV2Countries() {
    return this.geoService.findCountries();
  }

  @Get('v2/localities/:id')
  findV2Locality(@Param('id') id: string) {
    return this.geoService.findV2LocalityById(id);
  }

  @Get('v2/localities/:id/neighborhoods')
  findV2Neighborhoods(
    @Param('id') id: string,
    @Query() query: SearchNeighborhoodsQueryDto,
  ) {
    return this.geoService.findV2Neighborhoods(id, query.q, query.limit);
  }

  @Get('v2/neighborhoods/:id/subneighborhoods')
  findV2SubNeighborhoods(
    @Param('id') id: string,
    @Query() query: SearchNeighborhoodsQueryDto,
  ) {
    return this.geoService.findV2SubNeighborhoods(id, query.q, query.limit);
  }

  @Get('v2/subneighborhoods/:id')
  findSubNeighborhoodById(@Param('id') id: string) {
    return this.geoService.findSubNeighborhoodById(id);
  }

  @Get('provinces')
  @ApiOperation({ summary: 'List provinces (Argentina catalog)' })
  @ApiOkResponse({
    description: 'List of provinces',
    type: ProvinceResponseDto,
    isArray: true,
  })
  findProvinces() {
    return this.geoService.findProvinces();
  }

  @Get('v2/provinces/:id/departments')
  @ApiOperation({
    summary: 'List accredited departments for V2 geographic selectors',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'Province not found' })
  findV2Departments(@Param('id') id: string) {
    return this.geoService.findV2Departments(id);
  }

  @Get('v2/provinces/:id/caba-neighborhoods')
  @ApiOperation({
    summary: 'List official V2 CABA neighborhoods across communes',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'CABA province not found' })
  findV2CabaNeighborhoods(@Param('id') id: string) {
    return this.geoService.findV2CabaNeighborhoods(id);
  }

  @Get('v2/departments/:id/localities')
  @ApiOperation({
    summary: 'List V2-selectable localities in an accredited department',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'Department not found' })
  findV2Localities(
    @Param('id') id: string,
    @Query() query: SearchLocalitiesQueryDtoForProvince,
  ) {
    return this.geoService.findV2Localities(id, query.q, query.limit);
  }

  @Get('localities/search')
  @ApiOperation({ summary: 'Search localities by name (autocomplete)' })
  @ApiOkResponse({
    description: 'Matching localities',
    type: LocalitySearchResultDto,
    isArray: true,
  })
  searchLocalities(@Query() query: SearchLocalitiesQueryDto) {
    return this.geoService.searchLocalities(
      query.q,
      query.provinceId,
      query.limit,
    );
  }

  @Get('provinces/:id/localities')
  @ApiOperation({ summary: 'List localities for a province' })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'List of localities',
    type: LocalityResponseDto,
    isArray: true,
  })
  @ApiNotFoundResponse({ description: 'Province not found' })
  findLocalitiesByProvince(
    @Param('id') id: string,
    @Query() query: SearchLocalitiesQueryDtoForProvince,
  ) {
    return this.geoService.findLocalitiesByProvinceId(id, query.q, query.limit);
  }

  @Get('localities/:id/neighborhoods')
  @ApiOperation({ summary: 'List neighborhoods for a locality' })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'List of neighborhoods',
    type: NeighborhoodResponseDto,
    isArray: true,
  })
  @ApiNotFoundResponse({ description: 'Locality not found' })
  findNeighborhoodsByLocality(
    @Param('id') id: string,
    @Query() query: SearchNeighborhoodsQueryDto,
  ) {
    return this.geoService.findNeighborhoodsByLocalityId(
      id,
      query.q,
      query.limit,
    );
  }
}
