import {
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
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { GeoCatalogQueryDto } from '../dto/geo-catalog-query.dto';
import { GeoCatalogService } from '../services/geo-catalog.service';
import { GlobalGeoAdminGuard } from '../guards/global-geo-admin.guard';
import { GeoCatalogWriteService } from '../services/geo-catalog-write.service';
import {
  CreateGeoCatalogDto,
  UpdateGeoCatalogDto,
} from '../dto/geo-catalog-write.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type';

@ApiTags('Platform Geographic Catalog')
@Controller('platform/geo-catalog')
@UseGuards(JwtAuthGuard, RolesGuard, GlobalGeoAdminGuard)
@Roles(UserRole.SUPER_ADMIN)
export class GeoCatalogController {
  constructor(
    private readonly catalog: GeoCatalogService,
    private readonly write: GeoCatalogWriteService,
  ) {}

  @Get('availability')
  availability() {
    return this.write.available().then((ready) => ({ ready }));
  }

  @Post(':level')
  create(
    @Param('level') level: string,
    @Body() dto: CreateGeoCatalogDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.write.create(this.catalog.level(level), dto, user.id);
  }

  @Patch(':level/:id')
  update(
    @Param('level') level: string,
    @Param('id') id: string,
    @Body() dto: UpdateGeoCatalogDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.write.update(this.catalog.level(level), id, dto, user.id);
  }

  @Get(':level/options')
  options(
    @Param('level') level: string,
    @Query('parentId') parentId = '',
    @Query('q') q = '',
  ) {
    if (q.length > 100 || parentId.length > 100) return [];
    return this.catalog.options(level, parentId, q);
  }

  @Get(':level/:id/impact')
  impact(@Param('level') level: string, @Param('id') id: string) {
    return this.catalog.impact(level, id);
  }

  @Get(':level')
  list(@Param('level') level: string, @Query() query: GeoCatalogQueryDto) {
    return this.catalog.list(level, query);
  }
}
