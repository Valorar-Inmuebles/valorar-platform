jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));
import { PropertyPublicationService } from './property-publication.service';

describe('public publication gate', () => {
  it('requires an enabled listing under the requested tenant to resolve a slug', async () => {
    const count = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    const transaction = jest.fn((callback: (tx: unknown) => Promise<unknown>) =>
      callback({
        tenant: { count },
        propertyPublication: { findUnique: jest.fn().mockResolvedValue(null) },
        propertyIdentityReservation: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
        property: { count },
      }),
    );
    const service = new PropertyPublicationService({
      $transaction: transaction,
    } as never);
    expect(await service.read('tenant-1', 'slug')).toEqual({
      revision: 0,
      state: 'NOT_FOUND',
    });
    const slugQuery = (count.mock.calls as unknown as Array<[unknown]>)[1]?.[0];
    expect(slugQuery).toMatchObject({
      where: {
        tenantId: 'tenant-1',
        listings: { some: { tenantId: 'tenant-1', publicationEnabled: true } },
      },
    });
  });
});
