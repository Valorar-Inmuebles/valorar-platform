jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('./services/s3-compatible-storage.service', () => ({
  S3CompatibleStorageService: class {},
}));
import { PropertyStorageService } from './property-storage.service';
import { PropertyStorageRepository } from './property-storage.repository';
import { S3CompatibleStorageService } from './services/s3-compatible-storage.service';
import {
  storageDigest,
  type ControlledUploadReceipt,
} from './property-storage.types';
import type { Prisma } from '../../../generated/prisma/client';

describe('controlled ownership upload boundary', () => {
  const issue = jest.fn<
    Promise<Prisma.StorageUploadIntentUncheckedCreateInput & { state: string }>,
    [Prisma.StorageUploadIntentUncheckedCreateInput]
  >();
  const claim = jest.fn();
  const settle = jest.fn();
  const replay = jest.fn();
  const put = jest.fn<
    Promise<ControlledUploadReceipt>,
    [string, Buffer, string, { tenantId: string; propertyId: string }]
  >();
  const sign = jest.fn();
  const remove = jest.fn();
  const service = new PropertyStorageService(
    { issue, claim, settle, replay } as unknown as PropertyStorageRepository,
    {
      describeBackend: () => ({
        backendId: 'isolated',
        namespace: 'simulated',
      }),
      getPublicUrl: (key: string) => `https://storage.invalid/${key}`,
      putCreateOnly: put,
      getSignedUploadUrl: sign,
      deleteObject: remove,
    } as unknown as S3CompatibleStorageService,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    issue.mockImplementation((data) =>
      Promise.resolve({ ...data, state: 'ISSUED' }),
    );
    claim.mockResolvedValue(undefined);
    put.mockImplementation((storageKey: string, body: Buffer) =>
      Promise.resolve({
        backendId: 'isolated',
        namespace: 'simulated',
        storageKey,
        contentDigest: storageDigest(body),
        generation: 'immutable-generation',
        receiptDigest: storageDigest('receipt'),
        createOnly: true,
      }),
    );
    settle.mockResolvedValue({ id: 'image' });
  });
  it('persists and claims intent before the single PUT, then settles from the adapter receipt', async () => {
    await service.upload(
      'tenant',
      'property',
      'idempotency-key-123',
      'image/webp',
      Buffer.from('image'),
    );
    expect(issue.mock.invocationCallOrder[0]).toBeLessThan(
      claim.mock.invocationCallOrder[0],
    );
    expect(claim.mock.invocationCallOrder[0]).toBeLessThan(
      put.mock.invocationCallOrder[0],
    );
    expect(put.mock.invocationCallOrder[0]).toBeLessThan(
      settle.mock.invocationCallOrder[0],
    );
    expect(issue.mock.calls[0][0]).toMatchObject({
      tenantId: 'tenant',
      propertyId: 'property',
      origin: 'CONTROLLED_UPLOAD',
      exclusive: true,
    });
    expect(put.mock.calls[0][3]).toEqual({
      tenantId: 'tenant',
      propertyId: 'property',
    });
    expect(remove).not.toHaveBeenCalled();
    expect(sign).not.toHaveBeenCalled();
  });
  it.each([
    'backendId',
    'namespace',
    'storageKey',
    'contentDigest',
    'receiptDigest',
    'generation',
  ])('does not settle a mismatched or missing %s receipt', async (field) => {
    const valid = put.getMockImplementation()!;
    put.mockImplementation(async (...args) => ({
      ...(await valid(...args)),
      [field]: '',
    }));
    await expect(
      service.upload(
        'tenant',
        'property',
        'idempotency-key-123',
        'image/webp',
        Buffer.from('image'),
      ),
    ).rejects.toThrow();
    expect(settle).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
  it('does not issue another PUT or compensate a failed claim or ambiguous provider result', async () => {
    claim.mockRejectedValueOnce(new Error('already claimed'));
    await expect(
      service.upload(
        'tenant',
        'property',
        'idempotency-key-123',
        'image/webp',
        Buffer.from('image'),
      ),
    ).rejects.toThrow();
    expect(put).not.toHaveBeenCalled();
    put.mockRejectedValueOnce(new Error('timeout'));
    await expect(
      service.upload(
        'tenant',
        'property',
        'idempotency-key-456',
        'image/webp',
        Buffer.from('image'),
      ),
    ).rejects.toThrow();
    expect(put).toHaveBeenCalledTimes(1);
    expect(settle).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
  it('records signed uploads before signing and never settles based on the URL', async () => {
    await service.issueSigned('tenant', 'property', 'image/webp');
    expect(issue.mock.calls[0][0]).toMatchObject({ origin: 'SIGNED_PUT' });
    expect(issue.mock.invocationCallOrder[0]).toBeLessThan(
      sign.mock.invocationCallOrder[0],
    );
    expect(settle).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
