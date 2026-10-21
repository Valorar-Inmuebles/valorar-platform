jest.mock('./property-permanent-deletion.repository', () => ({
  PropertyPermanentDeletionRepository: class {},
}));

import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { hasPermission, PLATFORM_ROLES } from '@repo/rbac';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { PropertyPermanentDeletionRepository } from './property-permanent-deletion.repository';
import { PropertyPermanentDeletionService } from './property-permanent-deletion.service';

describe('E1 permanent deletion authorization', () => {
  const user: AuthenticatedUser = {
    id: 'admin',
    name: 'Admin',
    email: 'admin@example.invalid',
    tenantId: 'tenant',
    role: 'TENANT_ADMIN',
  };
  const repository = { readContext: jest.fn(), configure: jest.fn() };
  const service = new PropertyPermanentDeletionService(
    repository as unknown as PropertyPermanentDeletionRepository,
  );
  const context = () => ({
    actor: {
      id: user.id,
      role: user.role,
      tenantId: user.tenantId,
      isActive: true,
    },
    tenant: {
      id: 'tenant',
      status: 'ACTIVE',
      settings: {
        propertyPermanentDeleteEnabled: true,
        propertyPermanentDeleteVersion: 1,
      },
    },
    property: {
      id: 'property',
      tenantId: 'tenant',
      isActive: false,
      rentalContracts: [] as { id: string }[],
    },
  });
  beforeEach(() => {
    jest.resetAllMocks();
    repository.readContext.mockResolvedValue(context());
  });

  it.each(['Propietario', 'Administrador'])(
    'authorizes approved TENANT_ADMIN mapping: %s',
    async () => {
      await expect(
        service.getEligibility('property', 'tenant', user),
      ).resolves.toMatchObject({
        eligible: true,
        executionAvailable: false,
        reasons: [],
        capabilityVersion: 1,
      });
    },
  );

  it.each(PLATFORM_ROLES.filter((role) => role !== 'TENANT_ADMIN'))(
    'denies %s despite enabled tenant or client permissions',
    async (role) => {
      const state = context();
      state.actor.role = role;
      repository.readContext.mockResolvedValue(state);
      const forged = {
        ...user,
        role: 'TENANT_ADMIN' as const,
        permissions: ['property.permanent_delete'],
      };
      await expect(
        service.getEligibility('property', 'tenant', forged),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.getEffectiveCapability('tenant', forged),
      ).resolves.toMatchObject({ effective: false, roleAllowed: false });
    },
  );

  it('keeps archive permissions independent for all canonical roles', () => {
    for (const role of PLATFORM_ROLES) {
      expect(hasPermission(role, 'property.delete')).toBe(
        ['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER'].includes(role),
      );
      expect(hasPermission(role, 'property.permanent_delete')).toBe(
        role === 'TENANT_ADMIN',
      );
    }
  });

  it('does not trust a prior capability after revocation', async () => {
    expect(
      (await service.getEffectiveCapability('tenant', user)).effective,
    ).toBe(true);
    const state = context();
    state.tenant.settings.propertyPermanentDeleteEnabled = false;
    state.tenant.settings.propertyPermanentDeleteVersion = 2;
    repository.readContext.mockResolvedValue(state);
    await expect(
      service.getEligibility('property', 'tenant', user),
    ).resolves.toMatchObject({
      eligible: false,
      reasons: ['CAPABILITY_DISABLED'],
      capabilityVersion: 2,
    });
  });

  it('denies absent settings instead of inheriting archive permissions', async () => {
    const state = {
      ...context(),
      tenant: { id: 'tenant', status: 'ACTIVE', settings: null },
    };
    repository.readContext.mockResolvedValue(state);
    await expect(
      service.getEffectiveCapability('tenant', user),
    ).resolves.toMatchObject({ enabled: false, effective: false, version: 0 });
  });

  it('blocks active properties and all linked contracts together', async () => {
    const state = context();
    state.property.isActive = true;
    state.property.rentalContracts = [{ id: 'contract' }];
    repository.readContext.mockResolvedValue(state);
    await expect(
      service.getEligibility('property', 'tenant', user),
    ).resolves.toMatchObject({
      eligible: false,
      reasons: ['PROPERTY_ACTIVE', 'HAS_LINKED_CONTRACTS'],
    });
  });

  it.each(['actor', 'tenant', 'property'])(
    'fails closed when %s is missing',
    async (missing) => {
      repository.readContext.mockResolvedValue({
        ...context(),
        [missing]: null,
      });
      await expect(
        service.getEligibility('property', 'tenant', user),
      ).rejects.toThrow(
        missing === 'property' ? NotFoundException : ForbiddenException,
      );
    },
  );

  it('denies inactive actor and suspended tenant', async () => {
    const state = context();
    state.actor.isActive = false;
    repository.readContext.mockResolvedValue(state);
    await expect(
      service.getEffectiveCapability('tenant', user),
    ).rejects.toThrow(ForbiddenException);
    state.actor.isActive = true;
    state.tenant.status = 'SUSPENDED';
    await expect(
      service.getEffectiveCapability('tenant', user),
    ).rejects.toThrow(ForbiddenException);
  });

  it('denies mismatched actor tenant and hides another tenant property', async () => {
    const state = context();
    state.actor.tenantId = 'other';
    repository.readContext.mockResolvedValue(state);
    await expect(
      service.getEligibility('property', 'tenant', user),
    ).rejects.toThrow(ForbiddenException);
    state.actor.tenantId = 'tenant';
    state.property.tenantId = 'other';
    await expect(
      service.getEligibility('property', 'tenant', user),
    ).rejects.toThrow(NotFoundException);
  });

  it('requires identity and effective tenant before querying', async () => {
    await expect(
      service.getEffectiveCapability(
        'tenant',
        undefined as unknown as AuthenticatedUser,
      ),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      service.getEffectiveCapability('', {
        ...user,
        role: 'SUPER_ADMIN',
        tenantId: null,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(repository.readContext).not.toHaveBeenCalled();
  });

  it('checks persisted SU identity when reading configuration', async () => {
    await expect(
      service.getConfiguration('tenant', { ...user, role: 'SUPER_ADMIN' }),
    ).rejects.toThrow(ForbiddenException);
    const state = context();
    state.actor.role = 'SUPER_ADMIN';
    repository.readContext.mockResolvedValue(state);
    await expect(
      service.getConfiguration('tenant', user),
    ).resolves.toMatchObject({ enabled: true, version: 1 });
  });
});
