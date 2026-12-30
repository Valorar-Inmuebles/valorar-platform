import { DevelopmentImageRepository } from '../../development-image/repositories/development-image.repository';
import { PropertyImageRepository } from './property-image.repository';
import { PrismaService } from '../../../prisma/prisma.service';

jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));

type Row = {
  id: string;
  tenantId: string;
  propertyId: string;
  developmentId: string;
  storageKey: string;
  url: string | null;
  altText: string | null;
  mimeType: string | null;
  fileSize: number | null;
  sortOrder: number;
  isCover: boolean;
  createdAt: Date;
  updatedAt: Date;
};
type Model = 'propertyImage' | 'developmentImage';

function fixture(model: Model) {
  let rows: Row[] = [];
  let serial = Promise.resolve();
  let failUpdate = false;
  const matching = (row: Row, where: Record<string, unknown>) =>
    Object.entries(where).every(([key, value]) =>
      key === 'id' && typeof value === 'object' && value && 'in' in value
        ? (value.in as string[]).includes(row.id)
        : row[key as keyof Row] === value,
    );

  const prisma = {
    $transaction: (work: (tx: unknown) => Promise<unknown>) => {
      const result = serial.then(async () => {
        const snapshot = rows.map((row) => ({ ...row }));
        const collection = {
          findMany: ({
            where,
            orderBy,
          }: {
            where: Partial<Row>;
            orderBy?: unknown;
          }) =>
            Promise.resolve(
              snapshot
                .filter((row) => matching(row, where))
                .sort((a, b) =>
                  orderBy
                    ? a.sortOrder - b.sortOrder ||
                      a.createdAt.getTime() - b.createdAt.getTime()
                    : 0,
                ),
            ),
          findFirst: ({ where }: { where: Partial<Row> }) =>
            Promise.resolve(
              snapshot.find((row) => matching(row, where)) ?? null,
            ),
          create: ({ data }: { data: Partial<Row> }) => {
            const row: Row = {
              id: `image-${snapshot.length + 1}`,
              tenantId: 'tenant',
              propertyId: 'root',
              developmentId: 'root',
              storageKey: '',
              url: null,
              altText: null,
              mimeType: null,
              fileSize: null,
              sortOrder: 0,
              isCover: false,
              createdAt: new Date(2026, 0, snapshot.length + 1),
              updatedAt: new Date(),
              ...data,
            };
            snapshot.push(row);
            return Promise.resolve(row);
          },
          update: ({
            where,
            data,
          }: {
            where: { id: string };
            data: Partial<Row>;
          }) => {
            if (failUpdate) {
              failUpdate = false;
              throw new Error('Failed transaction');
            }
            const row = snapshot.find(
              (candidate) => candidate.id === where.id,
            )!;
            Object.assign(row, data);
            return Promise.resolve(row);
          },
          updateMany: ({
            where,
            data,
          }: {
            where: Partial<Row>;
            data: Partial<Row>;
          }) => {
            snapshot
              .filter((row) => matching(row, where))
              .forEach((row) => Object.assign(row, data));
            return Promise.resolve({ count: 1 });
          },
          deleteMany: ({ where }: { where: Record<string, unknown> }) => {
            const before = snapshot.length;
            for (let i = snapshot.length - 1; i >= 0; i--)
              if (matching(snapshot[i], where)) snapshot.splice(i, 1);
            return Promise.resolve({ count: before - snapshot.length });
          },
        };
        const tx = {
          $queryRaw: (
            _sql: TemplateStringsArray,
            id: string,
            tenantId: string,
          ) =>
            Promise.resolve(
              id === 'root' && tenantId === 'tenant' ? [{ id }] : [],
            ),
          [model]: collection,
          [model === 'propertyImage' ? 'developmentImage' : 'propertyImage']: {
            findFirst: () => Promise.resolve(null),
          },
        };
        const value = await work(tx);
        rows = snapshot;
        return value;
      });
      serial = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
  };
  const repo =
    model === 'propertyImage'
      ? new PropertyImageRepository(prisma as unknown as PrismaService)
      : new DevelopmentImageRepository(prisma as unknown as PrismaService);
  const create = (key: string, order: number) => {
    const data = {
      tenantId: 'tenant',
      storageKey: key,
      url: key,
      mimeType: 'image/png',
      fileSize: 10,
      sortOrder: order,
      isCover: false,
    };
    return model === 'propertyImage'
      ? (repo as PropertyImageRepository).createWithCoverHandling(
          { ...data, propertyId: 'root' },
          false,
        )
      : (repo as DevelopmentImageRepository).createWithCoverHandling(
          { ...data, developmentId: 'root' },
          false,
        );
  };
  return {
    repo,
    create,
    rows: () => rows,
    fail: () => {
      failUpdate = true;
    },
  };
}

describe.each(['propertyImage', 'developmentImage'] as const)(
  '%s gallery writes',
  (model) => {
    it('serializes concurrent registration and recovers the same storage key', async () => {
      const { create, rows } = fixture(model);
      const results = await Promise.all([
        create('first', 0),
        create('first', 0),
      ]);
      expect(results[0].id).toBe(results[1].id);
      expect(rows()).toHaveLength(1);
      expect(rows()[0]).toMatchObject({ isCover: true, sortOrder: 0 });
    });

    it('appends completed uploads in registration order despite stale selection positions', async () => {
      const { create, repo, rows } = fixture(model);
      await create('first', 0);
      await create('second', 1);
      await repo.reorderMany('tenant', 'root', [
        { id: 'image-2', sortOrder: 0 },
        { id: 'image-1', sortOrder: 1 },
      ]);
      await create('third', 0);
      expect(
        rows()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((row) => [row.id, row.isCover]),
      ).toEqual([
        ['image-2', true],
        ['image-1', false],
        ['image-3', false],
      ]);
    });

    it('updates order and cover atomically, rolls back on failure, rejects foreign/stale ids', async () => {
      const { repo, create, rows, fail } = fixture(model);
      await create('first', 0);
      await create('second', 1);
      await create('third', 2);
      const order = [
        { id: 'image-3', sortOrder: 0 },
        { id: 'image-1', sortOrder: 1 },
        { id: 'image-2', sortOrder: 2 },
      ];
      fail();
      await expect(repo.reorderMany('tenant', 'root', order)).rejects.toThrow(
        'Failed transaction',
      );
      expect(rows().find((row) => row.isCover)?.id).toBe('image-1');
      await expect(
        repo.reorderMany('other-tenant', 'root', order),
      ).rejects.toThrow();
      await expect(
        repo.reorderMany('tenant', 'root', [{ id: 'other', sortOrder: 0 }]),
      ).rejects.toThrow();
      await repo.reorderMany('tenant', 'root', order);
      expect(
        rows()
          .filter((row) => row.isCover)
          .map((row) => row.id),
      ).toEqual(['image-3']);
      expect(rows().find((row) => row.isCover)?.sortOrder).toBe(0);
    });

    it('promotes the next image by order on individual and batch deletion', async () => {
      const { repo, create, rows } = fixture(model);
      await create('first', 0);
      await create('second', 1);
      await create('third', 2);
      await repo.reorderMany('tenant', 'root', [
        { id: 'image-3', sortOrder: 0 },
        { id: 'image-1', sortOrder: 1 },
        { id: 'image-2', sortOrder: 2 },
      ]);
      await repo.deleteManyWithPromotion(
        ['image-3', 'image-2'],
        'tenant',
        'root',
      );
      expect(rows().map((row) => [row.id, row.sortOrder, row.isCover])).toEqual(
        [['image-1', 0, true]],
      );
      await repo.deleteManyWithPromotion(['image-1'], 'tenant', 'root');
      expect(rows()).toHaveLength(0);
    });

    it('moves an explicitly chosen cover to position zero', async () => {
      const { repo, create, rows } = fixture(model);
      await create('first', 0);
      await create('second', 1);
      await repo.updateWithCoverHandling(
        'image-2',
        'tenant',
        'root',
        { isCover: true },
        true,
      );
      expect(rows().find((row) => row.isCover)).toMatchObject({
        id: 'image-2',
        sortOrder: 0,
      });
      expect(rows().find((row) => row.id === 'image-1')?.sortOrder).toBe(1);
    });
  },
);
