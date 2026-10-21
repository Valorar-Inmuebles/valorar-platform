import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../../generated/prisma/client';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireTenant } from '../../common/decorators/require-tenant.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { TenantGuard } from '../auth/guards/tenant.guard';
import {
  PropertyDeletionCapabilityDto,
  PropertyDeletionConfigurationDto,
  PropertyDeletionEligibilityDto,
  UpdatePropertyDeletionCapabilityDto,
} from './dto/property-permanent-deletion.dto';
import { PropertyPermanentDeletionService } from './property-permanent-deletion.service';
import { PropertyDeletionEngineService } from './engine/property-deletion-engine.service';
import {
  PropertyDeletionConfirmationDto,
  PropertyDeletionRequestDto,
} from './dto/property-deletion-request.dto';

@ApiTags('Property permanent deletion authorization')
@Controller('properties')
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard, PermissionsGuard)
@RequireTenant()
export class PropertyPermanentDeletionController {
  constructor(
    private readonly service: PropertyPermanentDeletionService,
    private readonly engine: PropertyDeletionEngineService,
  ) {}

  @Post(':id/permanent-deletion-request')
  @Roles(UserRole.TENANT_ADMIN)
  @RequirePermissions('property.permanent_delete')
  @Header('Cache-Control', 'private, no-store')
  request(
    @Param('id') id: string,
    @Body() dto: PropertyDeletionRequestDto,
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engine.prepare(tenantId, id, user, dto.idempotencyKey);
  }

  @Post('permanent-deletion-operations/:operationId/execute')
  @HttpCode(200)
  @Roles(UserRole.TENANT_ADMIN)
  @RequirePermissions('property.permanent_delete')
  @Header('Cache-Control', 'private, no-store')
  execute(
    @Param('operationId') id: string,
    @Body() _dto: PropertyDeletionConfirmationDto,
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // The existing transactional E3_NOT_READY barrier remains unconditional.
    return this.engine.execute(tenantId, id, user);
  }

  @Post('permanent-deletion-operations/:operationId/abort')
  @Roles(UserRole.TENANT_ADMIN)
  @RequirePermissions('property.permanent_delete')
  @Header('Cache-Control', 'private, no-store')
  abort(
    @Param('operationId') id: string,
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engine.abort(tenantId, id, user);
  }

  @Get('permanent-deletion-operations/:operationId')
  @Roles(UserRole.TENANT_ADMIN)
  @RequirePermissions('property.permanent_delete')
  @Header('Cache-Control', 'private, no-store')
  operation(
    @Param('operationId') id: string,
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engine.get(tenantId, id, user);
  }

  @Get(':id/permanent-deletion-review')
  @Roles(UserRole.TENANT_ADMIN)
  @RequirePermissions('property.permanent_delete')
  @Header('Cache-Control', 'private, no-store')
  review(
    @Param('id') id: string,
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engine.review(tenantId, id, user);
  }

  @Get('permanent-deletion-capability')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: PropertyDeletionCapabilityDto })
  capability(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.getEffectiveCapability(tenantId, user);
  }

  @Get(':id/permanent-deletion-eligibility')
  @Roles(UserRole.TENANT_ADMIN)
  @RequirePermissions('property.permanent_delete')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: PropertyDeletionEligibilityDto })
  eligibility(
    @Param('id') id: string,
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.getEligibility(id, tenantId, user);
  }
}

@ApiTags('Platform Tenants')
@Controller('platform/tenants/:id/property-permanent-deletion')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class PlatformPropertyDeletionController {
  constructor(private readonly service: PropertyPermanentDeletionService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: PropertyDeletionConfigurationDto })
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.getConfiguration(id, user);
  }

  @Patch()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: PropertyDeletionConfigurationDto })
  update(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePropertyDeletionCapabilityDto,
  ) {
    return this.service.configure(id, user, dto);
  }
}
