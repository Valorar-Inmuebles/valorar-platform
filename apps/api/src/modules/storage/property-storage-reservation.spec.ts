jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
import { PropertyStorageRepository } from './property-storage.repository';

describe('owned-v1 writer fencing against a prepared deletion', () => {
  const rootLock = jest.fn();
  const updateMany = jest.fn();
  const imageCreate = jest.fn();
  const tx = {
    $queryRaw: rootLock,
    storageUploadIntent: {
      updateMany,
      findFirstOrThrow: jest
        .fn()
        .mockResolvedValue({ storageKey: 'owned-v1/id.webp' }),
      update: jest.fn(),
    },
    propertyImage: { count: jest.fn(), create: imageCreate },
  };
  const prisma = {
    $transaction: jest.fn((work: (value: typeof tx) => Promise<unknown>) =>
      work(tx),
    ),
  };
  const repository = new PropertyStorageRepository(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
    rootLock.mockResolvedValue([
      { isActive: true, pendingDeletionOperationId: 'prepared-op' },
    ]);
  });

  it('rejects a claim that races with reservation before issuing a PUT', async () => {
    await expect(
      repository.claim('tenant-a', 'property-a', 'intent'),
    ).rejects.toThrow('La propiedad no admite uploads.');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('cannot settle an in-flight PUT after reservation or create image metadata', async () => {
    await expect(
      repository.settle('tenant-a', 'property-a', 'intent', {
        receiptDigest: 'a'.repeat(64),
        generation: 'acquisition-v1:intent',
      }),
    ).rejects.toThrow('La propiedad no admite uploads.');
    expect(imageCreate).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });
});
