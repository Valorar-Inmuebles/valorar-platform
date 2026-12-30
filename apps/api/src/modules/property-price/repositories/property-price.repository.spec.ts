import { ConflictException } from '@nestjs/common';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import type { PrismaService } from '../../../prisma/prisma.service';
import { PropertyPriceRepository } from './property-price.repository';

jest.mock('../../../../generated/prisma/client', () => ({
  Prisma: {
    PrismaClientKnownRequestError: jest.requireActual<
      typeof import('@prisma/client/runtime/client')
    >('@prisma/client/runtime/client').PrismaClientKnownRequestError,
  },
}));

jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));

describe('PropertyPriceRepository.createWithPrimaryHandling', () => {
  const data = {
    tenantId: 'tenant-a',
    listingId: 'listing-a',
    currency: 'USD' as const,
    amount: 100,
    isPrimary: false,
  };

  function setup(existing: Array<{ currency: 'ARS' | 'USD' }>) {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ acquired: '' }]),
      propertyPrice: {
        findMany: jest.fn().mockResolvedValue(existing),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest
          .fn()
          .mockImplementation(({ data: value }) => Promise.resolve(value)),
      },
    };
    const prisma = {
      $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    };
    const repository = new PropertyPriceRepository(
      prisma as unknown as PrismaService,
    );
    return { tx, repository };
  }

  it('rejects a duplicate after obtaining the transaction lock', async () => {
    const { tx, repository } = setup([{ currency: 'USD' }]);
    await expect(repository.createWithPrimaryHandling(data)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.propertyPrice.findMany).toHaveBeenCalledTimes(1);
    expect(tx.propertyPrice.create).not.toHaveBeenCalled();
  });

  it('chooses the first price as primary and preserves a different currency', async () => {
    const first = setup([]);
    await first.repository.createWithPrimaryHandling(data);
    expect(first.tx.propertyPrice.create).toHaveBeenCalledWith({
      data: { ...data, isPrimary: true },
    });
    const second = setup([{ currency: 'ARS' }]);
    await second.repository.createWithPrimaryHandling(data);
    expect(second.tx.propertyPrice.updateMany).not.toHaveBeenCalled();
    expect(second.tx.propertyPrice.create).toHaveBeenCalledWith({
      data: { ...data, isPrimary: false },
    });
  });

  it('maps a concurrent database unique violation to a domain conflict', async () => {
    const { tx, repository } = setup([]);
    tx.propertyPrice.create.mockRejectedValueOnce(
      new PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { target: ['listingId', 'currency'] },
      }),
    );
    await expect(repository.createWithPrimaryHandling(data)).rejects.toThrow(
      ConflictException,
    );
  });
});
