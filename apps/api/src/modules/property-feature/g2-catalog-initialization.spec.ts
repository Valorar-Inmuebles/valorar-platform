jest.mock('../../../generated/prisma/client', () => ({
  PropertyType: Object.fromEntries(
    [
      'HOUSE',
      'APARTMENT',
      'PH',
      'OFFICE',
      'COMMERCIAL',
      'WAREHOUSE',
      'INDUSTRIAL',
      'LAND',
      'FIELD',
      'GARAGE',
      'COUNTRY_HOUSE',
      'OTHER',
    ].map((code) => [code, code]),
  ),
  PropertyFeatureContext: {
    PROPERTY: 'PROPERTY',
    BUILDING: 'BUILDING',
    DEVELOPMENT: 'DEVELOPMENT',
    DEVELOPMENT_TYPOLOGY: 'DEVELOPMENT_TYPOLOGY',
  },
  PropertyFeatureSelectionMode: { SINGLE: 'SINGLE', MULTIPLE: 'MULTIPLE' },
  PropertyFeatureCategory: {
    GENERAL: 'GENERAL',
    SERVICE: 'SERVICE',
    ROOM: 'ROOM',
    AMENITY: 'AMENITY',
  },
}));

import {
  PropertyFeatureContext,
  PropertyType,
} from '../../../generated/prisma/client';
import {
  G2_FEATURES,
  G2_GROUPS,
  G2_OPTION_SETS,
  G2_PENDING_SLUGS,
  G2_PROPERTY_TYPES,
  G2_SUBTYPES,
} from '../../../prisma/g2-catalog-data';
import {
  assertG2Spec,
  buildG2Applicability,
  initializeG2Catalog,
} from '../../../prisma/initialize-g2-catalog';
import {
  SEED_PROPERTY_FEATURES,
  seedPropertyFeatures,
} from '../../../prisma/seed-features';
import type { PrismaClient } from '../../../generated/prisma/client';

describe('G2 structural catalog preparation', () => {
  it('covers each original feature exactly once while leaving uncertain rules inert', () => {
    expect(assertG2Spec).not.toThrow();
    expect(Object.keys(G2_FEATURES)).toHaveLength(44);
    const ids = new Map(
      SEED_PROPERTY_FEATURES.map(({ slug }, index) => [
        slug,
        `existing-${index}`,
      ]),
    );
    const rules = buildG2Applicability(ids);
    expect(
      rules.filter(
        (rule) =>
          rule.context === PropertyFeatureContext.PROPERTY &&
          rule.featureId === ids.get('agua-corriente'),
      ),
    ).toHaveLength(12);
    expect(
      rules
        .filter(
          (rule) =>
            rule.featureId === ids.get('cochera-cubierta') &&
            rule.context === PropertyFeatureContext.PROPERTY,
        )
        .map((rule) => rule.propertyType),
    ).toEqual([PropertyType.GARAGE]);
    expect(
      rules.some(
        (rule) =>
          rule.context === PropertyFeatureContext.PROPERTY &&
          rule.featureId === ids.get('portero'),
      ),
    ).toBe(false);
    expect(G2_PENDING_SLUGS).toContain('cochera-superior');
    expect(G2_OPTION_SETS).toHaveLength(3);
    expect(G2_GROUPS).toHaveLength(9);
    expect(
      rules.every((rule) =>
        rule.context === PropertyFeatureContext.PROPERTY
          ? rule.propertyType !== undefined
          : rule.propertyType === undefined,
      ),
    ).toBe(true);
  });

  it('never reactivates or overwrites SU-managed feature metadata on a repeat seed', async () => {
    const stored = new Map<
      string,
      { id: string; isActive: boolean; name: string }
    >([
      [
        'pileta',
        { id: 'historical-id', isActive: false, name: 'Piscina editada' },
      ],
    ]);
    const createMany = jest.fn(
      ({
        data,
      }: {
        data: typeof SEED_PROPERTY_FEATURES;
        skipDuplicates: boolean;
      }) => {
        let count = 0;
        for (const item of data) {
          if (stored.has(item.slug)) continue;
          stored.set(item.slug, {
            id: `new-${item.slug}`,
            isActive: true,
            name: item.name,
          });
          count++;
        }
        return Promise.resolve({ count });
      },
    );
    const client = {
      propertyFeature: { createMany },
    } as unknown as PrismaClient;
    expect(await seedPropertyFeatures(client)).toBe(43);
    expect(await seedPropertyFeatures(client)).toBe(0);
    expect(stored.get('pileta')).toEqual({
      id: 'historical-id',
      isActive: false,
      name: 'Piscina editada',
    });
    expect(createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
  });

  it('does not rewrite previously initialized groups or feature assignments', async () => {
    const tx = {
      $queryRaw: jest.fn(() => Promise.resolve([])),
      propertyFeature: {
        findMany: jest.fn(() =>
          Promise.resolve(
            SEED_PROPERTY_FEATURES.map(({ slug, category }, index) => ({
              id: `historical-${index}`,
              slug,
              category,
              groupId: 'SU-edited-group',
            })),
          ),
        ),
        update: jest.fn(),
      },
      propertyFeatureGroup: {
        findMany: jest.fn(() =>
          Promise.resolve(G2_GROUPS.map(({ code }) => ({ code }))),
        ),
        createMany: jest.fn(),
      },
      propertyTypeCatalog: {
        findMany: jest.fn(() =>
          Promise.resolve(G2_PROPERTY_TYPES.map(({ code }) => ({ code }))),
        ),
        createMany: jest.fn(),
      },
      propertySubtype: {
        findMany: jest.fn(() =>
          Promise.resolve(G2_SUBTYPES.map(({ code }) => ({ code }))),
        ),
      },
      propertySubtypeType: { count: jest.fn(() => Promise.resolve(12)) },
      propertyFeatureOptionSet: {
        findMany: jest.fn(() =>
          Promise.resolve(G2_OPTION_SETS.map(({ code }) => ({ code }))),
        ),
      },
      propertyFeatureApplicability: {
        count: jest.fn(() => Promise.resolve(300)),
        createMany: jest.fn(),
      },
      propertyFeatureSynonym: { count: jest.fn(() => Promise.resolve(4)) },
    };
    const client = {
      $transaction: (fn: (value: typeof tx) => Promise<string>) => fn(tx),
    } as unknown as PrismaClient;
    expect(await initializeG2Catalog(client)).toBe('already-initialized');
    expect(tx.propertyFeature.update).not.toHaveBeenCalled();
    expect(tx.propertyFeatureGroup.createMany).not.toHaveBeenCalled();
    expect(tx.propertyTypeCatalog.createMany).not.toHaveBeenCalled();
    expect(tx.propertyFeatureApplicability.createMany).not.toHaveBeenCalled();
  });

  it('aborts before inserting when an environment has partial catalog metadata', async () => {
    const tx = {
      $queryRaw: jest.fn(() => Promise.resolve([])),
      propertyFeature: {
        findMany: jest.fn(() =>
          Promise.resolve(
            SEED_PROPERTY_FEATURES.map(({ slug, category }, index) => ({
              id: `existing-${index}`,
              slug,
              category,
              groupId: null,
            })),
          ),
        ),
        update: jest.fn(),
      },
      propertyFeatureGroup: {
        findMany: jest.fn(() => Promise.resolve([])),
        createMany: jest.fn(),
      },
      propertyTypeCatalog: {
        findMany: jest.fn(() =>
          Promise.resolve([{ code: PropertyType.HOUSE }]),
        ),
        createMany: jest.fn(),
      },
      propertySubtype: { findMany: jest.fn(() => Promise.resolve([])) },
      propertySubtypeType: { count: jest.fn(() => Promise.resolve(0)) },
      propertyFeatureOptionSet: {
        findMany: jest.fn(() => Promise.resolve([])),
      },
      propertyFeatureApplicability: {
        count: jest.fn(() => Promise.resolve(0)),
      },
      propertyFeatureSynonym: { count: jest.fn(() => Promise.resolve(0)) },
    };
    const client = {
      $transaction: (fn: (value: typeof tx) => Promise<string>) => fn(tx),
    } as unknown as PrismaClient;
    await expect(initializeG2Catalog(client)).rejects.toThrow(
      'partial or custom metadata',
    );
    expect(tx.propertyFeatureGroup.createMany).not.toHaveBeenCalled();
    expect(tx.propertyTypeCatalog.createMany).not.toHaveBeenCalled();
    expect(tx.propertyFeature.update).not.toHaveBeenCalled();
  });

  it('rejects nine groups without the remaining catalog rather than treating them as initialized', async () => {
    const tx = {
      $queryRaw: jest.fn(() => Promise.resolve([])),
      propertyFeature: {
        findMany: jest.fn(() =>
          Promise.resolve(
            SEED_PROPERTY_FEATURES.map(({ slug, category }, index) => ({
              id: `existing-${index}`,
              slug,
              category,
              groupId: null,
            })),
          ),
        ),
        update: jest.fn(),
      },
      propertyFeatureGroup: {
        findMany: jest.fn(() =>
          Promise.resolve(G2_GROUPS.map(({ code }) => ({ code }))),
        ),
      },
      propertyTypeCatalog: { findMany: jest.fn(() => Promise.resolve([])) },
      propertySubtype: { findMany: jest.fn(() => Promise.resolve([])) },
      propertySubtypeType: { count: jest.fn(() => Promise.resolve(0)) },
      propertyFeatureOptionSet: {
        findMany: jest.fn(() => Promise.resolve([])),
      },
      propertyFeatureApplicability: {
        count: jest.fn(() => Promise.resolve(0)),
      },
      propertyFeatureSynonym: { count: jest.fn(() => Promise.resolve(0)) },
    };
    const client = {
      $transaction: (fn: (value: typeof tx) => Promise<string>) => fn(tx),
    } as unknown as PrismaClient;
    await expect(initializeG2Catalog(client)).rejects.toThrow(
      'partially initialized',
    );
    expect(tx.propertyFeature.update).not.toHaveBeenCalled();
  });
});
