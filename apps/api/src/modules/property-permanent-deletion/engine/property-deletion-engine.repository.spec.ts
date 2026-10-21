jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));
jest.mock('./property-deletion-execution-gate', () => ({
  assertPropertyDeletionExecutionReleased: jest.fn(),
}));
jest.mock('../web/property-web.enqueue', () => ({
  enqueuePropertyWebTasks: jest.fn(),
}));
import type { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { PropertyDeletionEngineRepository } from './property-deletion-engine.repository';
import { PropertyDeletionBlocked } from './property-deletion-engine.types';
import { assertPropertyDeletionExecutionReleased } from './property-deletion-execution-gate';
import { enqueuePropertyWebTasks } from '../web/property-web.enqueue';

describe('E2 transaction boundary — simulated persistence only', () => {
  const repository = new PropertyDeletionEngineRepository({} as PrismaService);
  const gate = jest.mocked(assertPropertyDeletionExecutionReleased);
  const update = jest.fn();
  const remove = jest.fn();
  const event = jest.fn();
  const find = jest.fn();
  const retire = jest.fn();
  const tx = {
    $queryRaw: retire,
    propertyDeletionOperation: { update, findUniqueOrThrow: find },
    property: { deleteMany: remove },
    propertyDeletionEvent: { create: event },
  } as unknown as Prisma.TransactionClient;
  beforeEach(() => {
    jest.resetAllMocks();
    remove.mockResolvedValue({ count: 1 });
    find.mockResolvedValue({ id: 'operation', state: 'DB_DELETED' });
  });

  it('does not issue DELETE or advance durable state when E3 is closed', async () => {
    gate.mockImplementation(() => {
      throw new PropertyDeletionBlocked('E3_NOT_READY');
    });
    await expect(
      repository.commitDeletion(
        tx,
        'tenant',
        'operation',
        'property',
        'actor',
        new Date(),
      ),
    ).rejects.toMatchObject({ code: 'E3_NOT_READY' });
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(event).not.toHaveBeenCalled();
    expect(retire).not.toHaveBeenCalled();
    expect(enqueuePropertyWebTasks).not.toHaveBeenCalled();
  });

  it('scopes the dormant DELETE by tenant, archived state and exact operation', async () => {
    await repository.commitDeletion(
      tx,
      'tenant',
      'operation',
      'property',
      'actor',
      new Date(),
    );
    expect(remove).toHaveBeenCalledWith({
      where: {
        id: 'property',
        tenantId: 'tenant',
        isActive: false,
        pendingDeletionOperationId: 'operation',
      },
    });
    expect(enqueuePropertyWebTasks).toHaveBeenCalledWith(
      tx,
      'tenant',
      'operation',
      'property',
    );
    expect(
      jest.mocked(enqueuePropertyWebTasks).mock.invocationCallOrder[0],
    ).toBeLessThan(remove.mock.invocationCallOrder[0]);
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(
      retire.mock.invocationCallOrder[0],
    );
    expect(retire.mock.invocationCallOrder[0]).toBeLessThan(
      remove.mock.invocationCallOrder[0],
    );
    expect(remove.mock.invocationCallOrder[0]).toBeLessThan(
      event.mock.invocationCallOrder[0],
    );
  });

  it('throws on lost root match so the surrounding transaction rolls back', async () => {
    remove.mockResolvedValue({ count: 0 });
    await expect(
      repository.commitDeletion(
        tx,
        'tenant',
        'operation',
        'property',
        'actor',
        new Date(),
      ),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(event).not.toHaveBeenCalled();
  });

  it('propagates FK failure to roll back the entire database phase', async () => {
    remove.mockRejectedValue(new Error('simulated FK rejection'));
    await expect(
      repository.commitDeletion(
        tx,
        'tenant',
        'operation',
        'property',
        'actor',
        new Date(),
      ),
    ).rejects.toThrow('simulated FK rejection');
    expect(event).not.toHaveBeenCalled();
  });
});
