import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class PropertyPublicationService {
  constructor(private readonly prisma: PrismaService) {}
  async read(tenantId: string, slug?: string) {
    return this.prisma.$transaction(
      async (tx) => {
        if (
          !(await tx.tenant.count({
            where: { id: tenantId, status: 'ACTIVE' },
          }))
        )
          throw new NotFoundException();
        const publication = await tx.propertyPublication.findUnique({
          where: { tenantId },
        });
        const revision = publication?.revision ?? 0;
        if (slug === undefined) return { revision, state: 'AVAILABLE' };
        const retired = await tx.propertyIdentityReservation.findFirst({
          where: {
            tenantId,
            kind: 'SLUG',
            namespace: '',
            identityDigest: createHash('sha256')
              .update(`property-identity-v1:SLUG::${slug}`)
              .digest('hex'),
            identityValue: slug,
            state: 'RETIRED',
            operation: { dbDeletedAt: { not: null } },
          },
          select: { id: true },
        });
        if (retired) return { revision, state: 'GONE' };
        const exists = await tx.property.count({
          where: {
            tenantId,
            slug,
            isActive: true,
            images: { some: { tenantId, isCover: true } },
            listings: {
              some: {
                tenantId,
                publicationEnabled: true,
                OR: [
                  { status: { in: ['RESERVED', 'CLOSED'] } },
                  {
                    status: 'ACTIVE',
                    prices: { some: { tenantId, isPrimary: true } },
                  },
                ],
              },
            },
          },
        });
        return { revision, state: exists ? 'AVAILABLE' : 'NOT_FOUND' };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
