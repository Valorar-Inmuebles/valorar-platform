jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));
jest.mock('../../../../generated/prisma/client', () =>
  jest.requireActual<typeof import('../../../../generated/prisma/enums')>(
    '../../../../generated/prisma/enums',
  ),
);
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../../prisma/prisma.service';
import { UpdateOrganizationDto } from '../dto/update-organization.dto';
import { OrganizationRepository } from './organization.repository';

describe('Organization platform capability boundary', () => {
  it('rejects capability and version at the HTTP DTO boundary', async () => {
    const errors = await validate(
      plainToInstance(UpdateOrganizationDto, {
        propertyPermanentDeleteEnabled: true,
        propertyPermanentDeleteVersion: 99,
      }),
      { whitelist: true, forbidNonWhitelisted: true },
    );
    expect(errors.map((error) => error.property).sort()).toEqual([
      'propertyPermanentDeleteEnabled',
      'propertyPermanentDeleteVersion',
    ]);
  });

  it('filters platform fields even for an internal caller bypassing validation', async () => {
    const upsert = jest.fn().mockResolvedValue({});
    const repository = new OrganizationRepository({
      tenantSetting: { upsert },
    } as unknown as PrismaService);
    await repository.upsert('tenant', {
      companyName: 'Agency',
      propertyPermanentDeleteEnabled: true,
      propertyPermanentDeleteVersion: 99,
    } as UpdateOrganizationDto);
    expect(upsert).toHaveBeenCalledWith({
      where: { tenantId: 'tenant' },
      create: { tenantId: 'tenant', companyName: 'Agency' },
      update: { companyName: 'Agency' },
    });
  });
});
