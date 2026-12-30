jest.mock('../../../../generated/prisma/client', () => ({ Prisma: {} }));
jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import { ConflictException, NotFoundException } from '@nestjs/common';
import { DevelopmentRepository } from './development.repository';

function setup(current: Record<string, unknown> | null, cover = 1) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue(current ? [{ id: current.id }] : []),
    development: {
      findFirst: jest.fn().mockResolvedValue(current),
      update: jest.fn(),
    },
    developmentImage: { count: jest.fn().mockResolvedValue(cover) },
    developmentPublicationEvent: { create: jest.fn() },
  };
  const repository = new DevelopmentRepository({
    $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
  } as never);
  return { tx, repository };
}

describe('development web publication decision', () => {
  const draft = {
    id: 'dev-1',
    tenantId: 'tenant-1',
    publicationEnabled: false,
    isActive: true,
    title: 'Proyecto',
    shortDescription: 'Resumen',
    description: 'Descripción',
  };
  it('rejects a foreign root before touching content', async () => {
    const { repository, tx } = setup(null);
    await expect(
      repository.decidePublication('foreign', 'tenant-1', 'user-1', true),
    ).rejects.toThrow(NotFoundException);
    expect(tx.development.update).not.toHaveBeenCalled();
  });
  it('requires a cover to publish and never changes the decision on failure', async () => {
    const { repository, tx } = setup(draft, 0);
    await expect(
      repository.decidePublication(draft.id, draft.tenantId, 'user-1', true),
    ).rejects.toThrow(ConflictException);
    expect(tx.development.update).not.toHaveBeenCalled();
    expect(tx.developmentPublicationEvent.create).not.toHaveBeenCalled();
  });
  it('records a single explicit transition, keeping idempotent retries event-free', async () => {
    const { repository, tx } = setup(draft);
    await repository.decidePublication(
      draft.id,
      draft.tenantId,
      'user-1',
      true,
    );
    expect(tx.development.update).toHaveBeenCalledTimes(1);
    expect(tx.developmentPublicationEvent.create).toHaveBeenCalledWith({
      data: {
        tenantId: 'tenant-1',
        developmentId: 'dev-1',
        actorUserId: 'user-1',
        previousEnabled: false,
        enabled: true,
      },
    });
    const retry = setup({ ...draft, publicationEnabled: true }, 0);
    await retry.repository.decidePublication(
      draft.id,
      draft.tenantId,
      'user-1',
      true,
    );
    expect(retry.tx.development.update).not.toHaveBeenCalled();
    expect(retry.tx.developmentPublicationEvent.create).not.toHaveBeenCalled();
  });
});
