import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { hasPermission } from '@repo/rbac';
import type { Prisma } from '../../../generated/prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import {
  PropertyDeletionCapabilityDto,
  PropertyDeletionConfigurationDto,
  PropertyDeletionEligibilityDto,
  PropertyDeletionReason,
  UpdatePropertyDeletionCapabilityDto,
} from './dto/property-permanent-deletion.dto';
import {
  DeletionActor,
  PropertyPermanentDeletionRepository,
} from './property-permanent-deletion.repository';

@Injectable()
export class PropertyPermanentDeletionService {
  constructor(
    private readonly repository: PropertyPermanentDeletionRepository,
  ) {}

  async getEffectiveCapability(
    tenantId: string,
    user: AuthenticatedUser,
    transaction?: Prisma.TransactionClient,
  ): Promise<PropertyDeletionCapabilityDto> {
    this.assertIdentity(user, tenantId);
    const { actor, tenant } = await this.repository.readContext(
      tenantId,
      user.id,
      undefined,
      transaction,
    );
    this.assertOperationalContext(actor, tenant, tenantId);
    const roleAllowed = this.isAllowedRole(actor);
    const enabled = tenant!.settings?.propertyPermanentDeleteEnabled === true;
    return {
      ...new PropertyDeletionCapabilityDto(),
      tenantId,
      enabled,
      version: tenant!.settings?.propertyPermanentDeleteVersion ?? 0,
      roleAllowed,
      effective: enabled && roleAllowed,
    };
  }

  async getEligibility(
    propertyId: string,
    tenantId: string,
    user: AuthenticatedUser,
    transaction?: Prisma.TransactionClient,
  ): Promise<PropertyDeletionEligibilityDto> {
    this.assertIdentity(user, tenantId);
    if (!propertyId) throw new NotFoundException('Propiedad no encontrada.');
    const { actor, tenant, property } = await this.repository.readContext(
      tenantId,
      user.id,
      propertyId,
      transaction,
    );
    this.assertOperationalContext(actor, tenant, tenantId);
    if (!this.isAllowedRole(actor))
      throw new ForbiddenException(
        'Sólo el administrador de la inmobiliaria puede solicitar esta autorización.',
      );
    if (!property || property.tenantId !== tenantId)
      throw new NotFoundException('Propiedad no encontrada.');
    const reasons: PropertyDeletionReason[] = [];
    if (tenant!.settings?.propertyPermanentDeleteEnabled !== true)
      reasons.push('CAPABILITY_DISABLED');
    if (property.isActive !== false) reasons.push('PROPERTY_ACTIVE');
    if (property.rentalContracts.length > 0)
      reasons.push('HAS_LINKED_CONTRACTS');
    return {
      ...new PropertyDeletionEligibilityDto(),
      propertyId,
      tenantId,
      eligible: reasons.length === 0,
      reasons,
      capabilityVersion: tenant!.settings?.propertyPermanentDeleteVersion ?? 0,
    };
  }

  async getConfiguration(
    tenantId: string,
    user: AuthenticatedUser,
  ): Promise<PropertyDeletionConfigurationDto> {
    this.assertIdentity(user, tenantId);
    const { actor, tenant } = await this.repository.readContext(
      tenantId,
      user.id,
    );
    this.assertPlatformActor(actor);
    if (!tenant) throw new NotFoundException('Inmobiliaria no encontrada.');
    return {
      ...new PropertyDeletionConfigurationDto(),
      tenantId,
      enabled: tenant.settings?.propertyPermanentDeleteEnabled === true,
      version: tenant.settings?.propertyPermanentDeleteVersion ?? 0,
    };
  }

  async configure(
    tenantId: string,
    user: AuthenticatedUser,
    dto: UpdatePropertyDeletionCapabilityDto,
  ): Promise<PropertyDeletionConfigurationDto> {
    this.assertIdentity(user, tenantId);
    if (
      typeof dto?.enabled !== 'boolean' ||
      !Number.isInteger(dto.expectedVersion) ||
      dto.expectedVersion < 0 ||
      dto.expectedVersion > 2147483646
    ) {
      throw new BadRequestException(
        'Habilitación y versión válidas son obligatorias.',
      );
    }
    const result = await this.repository.configure(
      tenantId,
      user.id,
      dto.enabled,
      dto.expectedVersion,
      (actor) => this.assertPlatformActor(actor),
    );
    if (result.kind === 'missing')
      throw new NotFoundException('Inmobiliaria no encontrada.');
    if (result.kind === 'conflict')
      throw new ConflictException({
        code: 'CAPABILITY_VERSION_CONFLICT',
        message: 'La configuración cambió. Actualizá e intentá nuevamente.',
      });
    return {
      ...new PropertyDeletionConfigurationDto(),
      tenantId,
      enabled: result.enabled,
      version: result.version,
    };
  }

  private assertIdentity(
    user: AuthenticatedUser | undefined,
    tenantId: string,
  ) {
    if (!user?.id) throw new UnauthorizedException();
    if (!tenantId)
      throw new BadRequestException('Seleccioná una inmobiliaria.');
  }

  private assertPlatformActor(actor: DeletionActor | null) {
    if (actor?.isActive !== true || actor.role !== 'SUPER_ADMIN')
      throw new ForbiddenException(
        'Sólo Super Admin puede configurar esta capacidad.',
      );
  }

  private isAllowedRole(actor: DeletionActor | null): boolean {
    return (
      actor?.isActive === true &&
      actor.role === 'TENANT_ADMIN' &&
      hasPermission(actor.role, 'property.permanent_delete')
    );
  }

  private assertOperationalContext(
    actor: DeletionActor | null,
    tenant: { id: string; status: string } | null,
    tenantId: string,
  ) {
    if (
      actor?.isActive !== true ||
      !tenant ||
      tenant.id !== tenantId ||
      tenant.status !== 'ACTIVE' ||
      (actor.role !== 'SUPER_ADMIN' && actor.tenantId !== tenantId)
    ) {
      throw new ForbiddenException('Contexto de inmobiliaria no autorizado.');
    }
  }
}
