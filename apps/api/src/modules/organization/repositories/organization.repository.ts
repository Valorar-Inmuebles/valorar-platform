import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type { UpdateOrganizationDto } from '../dto/update-organization.dto';

@Injectable()
export class OrganizationRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByTenantId(tenantId: string) {
    return this.prisma.tenantSetting.findUnique({
      where: { tenantId },
    });
  }

  async upsert(tenantId: string, data: UpdateOrganizationDto) {
    // Explicit allowlist: platform-only capabilities must never be mass assigned,
    // including callers that bypass the HTTP ValidationPipe.
    const fields = [
      'companyName',
      'legalName',
      'logoUrl',
      'primaryColor',
      'secondaryColor',
      'phone',
      'whatsapp',
      'email',
      'website',
      'address',
      'facebookUrl',
      'instagramUrl',
      'linkedinUrl',
      'shortDescription',
      'seoTitle',
      'seoDescription',
      'propertyVisibilityPolicy',
      'propertyEditPolicy',
    ] as const satisfies readonly (keyof UpdateOrganizationDto)[];
    const settings = Object.fromEntries(
      fields
        .filter((field) => data[field] !== undefined)
        .map((field) => [field, data[field]]),
    ) as UpdateOrganizationDto;
    return this.prisma.tenantSetting.upsert({
      where: { tenantId },
      create: {
        tenantId,
        ...settings,
      },
      update: settings,
    });
  }

  findTenantSummary(tenantId: string) {
    return this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, slug: true },
    });
  }

  tenantExists(tenantId: string): Promise<boolean> {
    return this.prisma.tenant
      .count({ where: { id: tenantId } })
      .then((count) => count > 0);
  }
}
