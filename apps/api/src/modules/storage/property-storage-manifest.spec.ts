import type { Prisma } from '../../../generated/prisma/client';
import { captureStorageManifest } from './property-storage-manifest';

describe('storage manifest for a new root', () => {
  const coverage = jest.fn();
  const intents = jest.fn();
  const proofs = jest.fn();
  const tx = {
    propertyStorageCoverage: { findFirst: coverage },
    storageUploadIntent: { findMany: intents },
    propertyImageProvenance: { findMany: proofs },
    $queryRaw: jest.fn().mockResolvedValue([]),
  } as unknown as Prisma.TransactionClient;

  beforeEach(() => {
    jest.clearAllMocks();
    coverage.mockResolvedValue({ propertyId: 'fresh', tenantId: 'tenant-a' });
    intents.mockResolvedValue([]);
    proofs.mockResolvedValue([]);
  });

  it('has an empty, valid resource manifest with observed coverage and no images', async () => {
    await expect(
      captureStorageManifest(tx, 'tenant-a', 'fresh', []),
    ).resolves.toEqual([]);
    expect(coverage).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-a', propertyId: 'fresh' },
    });
  });

  it('rejects legacy roots even when their image list is empty', async () => {
    coverage.mockResolvedValue(null);
    await expect(
      captureStorageManifest(tx, 'tenant-a', 'fresh', []),
    ).rejects.toMatchObject({ code: 'OWNERSHIP_UNVERIFIED' });
  });

  it('rejects a pending controlled upload rather than forgetting its object', async () => {
    intents.mockResolvedValue([
      { origin: 'CONTROLLED_UPLOAD', state: 'UPLOADING' },
    ]);
    await expect(
      captureStorageManifest(tx, 'tenant-a', 'fresh', []),
    ).rejects.toMatchObject({ code: 'OWNERSHIP_UNVERIFIED' });
  });
});
