import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../../../generated/prisma/client';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { GlobalGeoAdminGuard } from '../../geo/guards/global-geo-admin.guard';
import {
  CATALOG_LEVELS,
  CatalogLevel,
  CatalogQueryDto,
  CatalogWriteDto,
  HistoryQueryDto,
} from '../dto/catalog.dto';
import { CatalogRepository } from '../repositories/catalog.repository';
import { CatalogService } from '../services/catalog.service';

function level(input: string): CatalogLevel {
  if (!CATALOG_LEVELS.includes(input as CatalogLevel))
    throw new BadRequestException('Sección de catálogo inválida');
  return input as CatalogLevel;
}

@ApiTags('Real Estate Catalog')
@Controller('real-estate-catalog')
@UseGuards(JwtAuthGuard)
export class CatalogReadController {
  constructor(private readonly repo: CatalogRepository) {}

  @Get(':level')
  list(@Param('level') input: string, @Query() query: CatalogQueryDto) {
    return this.repo.list(level(input), query, false);
  }
}

@ApiTags('Platform Real Estate Catalog')
@Controller('platform/real-estate-catalog')
@UseGuards(JwtAuthGuard, RolesGuard, GlobalGeoAdminGuard)
@Roles(UserRole.SUPER_ADMIN)
export class CatalogAdminController {
  constructor(
    private readonly repo: CatalogRepository,
    private readonly service: CatalogService,
  ) {}

  @Get('history') history(@Query() query: HistoryQueryDto) {
    return this.repo.history(query);
  }
  @Get(':level') list(
    @Param('level') input: string,
    @Query() query: CatalogQueryDto,
  ) {
    return this.repo.list(level(input), query, true);
  }
  @Get(':level/:id/impact') impact(
    @Param('level') input: string,
    @Param('id') id: string,
  ) {
    return this.service.impact(level(input), id);
  }
  @Post(':level') create(
    @Param('level') input: string,
    @Body() dto: CatalogWriteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.create(level(input), dto, user.id);
  }
  @Patch(':level/:id') update(
    @Param('level') input: string,
    @Param('id') id: string,
    @Body() dto: CatalogWriteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.update(level(input), id, dto, user.id);
  }
}
