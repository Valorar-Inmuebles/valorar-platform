import {
  Prisma,
  PropertyFeatureContext,
  PropertyFeatureSelectionMode,
  type PrismaClient,
} from '../generated/prisma/client';
import {
  G2_DEVELOPMENT_SLUGS,
  G2_FEATURES,
  G2_GROUPS,
  G2_OPTION_SETS,
  G2_PENDING_SLUGS,
  G2_PROPERTY_TYPES,
  G2_RESTRICTED_TYPES,
  G2_SUBTYPES,
  G2_SYNONYMS,
  G2_TYPOLOGY_SLUGS,
} from './g2-catalog-data';
import { SEED_PROPERTY_FEATURES } from './seed-features';

const expectedSlugs = Object.keys(G2_FEATURES);

export function assertG2Spec(): void {
  const seeded = new Set(SEED_PROPERTY_FEATURES.map(({ slug }) => slug));
  const groups = new Set<string>(G2_GROUPS.map(({ code }) => code));
  const sets = new Map<string, string>(
    G2_OPTION_SETS.map(({ code, group }) => [code, group]),
  );
  if (
    seeded.size !== 44 ||
    expectedSlugs.length !== 44 ||
    seeded.size !== expectedSlugs.length ||
    expectedSlugs.some((slug) => !seeded.has(slug)) ||
    Object.keys(G2_RESTRICTED_TYPES).some((slug) => !seeded.has(slug)) ||
    G2_PENDING_SLUGS.some((slug) => !seeded.has(slug)) ||
    [...G2_DEVELOPMENT_SLUGS, ...G2_TYPOLOGY_SLUGS].some(
      (slug) => !seeded.has(slug),
    ) ||
    expectedSlugs.some(
      (slug) =>
        !groups.has(G2_FEATURES[slug].group) ||
        (G2_FEATURES[slug].optionSet &&
          sets.get(G2_FEATURES[slug].optionSet) !== G2_FEATURES[slug].group),
    )
  ) {
    throw new Error(
      'G2 catalog specification does not match the 44 historical features.',
    );
  }
}

export function buildG2Applicability(
  featureIds: ReadonlyMap<string, string>,
): Prisma.PropertyFeatureApplicabilityCreateManyInput[] {
  assertG2Spec();
  const pending = new Set(G2_PENDING_SLUGS);
  const developments = new Set(G2_DEVELOPMENT_SLUGS);
  const typologies = new Set(G2_TYPOLOGY_SLUGS);
  return expectedSlugs.flatMap((slug) => {
    const id = featureIds.get(slug);
    if (!id) throw new Error(`Missing existing PropertyFeature: ${slug}`);
    const types = pending.has(slug)
      ? []
      : (G2_RESTRICTED_TYPES[slug] ??
        G2_PROPERTY_TYPES.map(({ code }) => code));
    const rows: Prisma.PropertyFeatureApplicabilityCreateManyInput[] =
      types.map((propertyType) => ({
        featureId: id,
        context: PropertyFeatureContext.PROPERTY,
        propertyType,
      }));
    if (developments.has(slug))
      rows.push({ featureId: id, context: PropertyFeatureContext.DEVELOPMENT });
    if (typologies.has(slug))
      rows.push({
        featureId: id,
        context: PropertyFeatureContext.DEVELOPMENT_TYPOLOGY,
      });
    return rows;
  });
}

// Read-only preflight. Deliberately not wired into the generic auth/demo seed.
export async function inspectG2Catalog(prisma: PrismaClient) {
  assertG2Spec();
  const [features, groups, subtypes, types] = await Promise.all([
    prisma.propertyFeature.findMany({
      where: { slug: { in: expectedSlugs } },
      select: { id: true, slug: true, category: true, groupId: true },
    }),
    prisma.propertyFeatureGroup.findMany({ select: { code: true, id: true } }),
    prisma.propertySubtype.findMany({ select: { code: true, id: true } }),
    prisma.propertyTypeCatalog.findMany({ select: { code: true } }),
  ]);
  const found = new Map(features.map((feature) => [feature.slug, feature]));
  const categories = new Map(
    SEED_PROPERTY_FEATURES.map(({ slug, category }) => [slug, category]),
  );
  return {
    features,
    groups,
    subtypes,
    types,
    missingSlugs: expectedSlugs.filter((slug) => !found.has(slug)),
    categoryDrift: features
      .filter((feature) => feature.category !== categories.get(feature.slug))
      .map(({ slug }) => slug),
    unmapped: features
      .filter(({ groupId }) => groupId === null)
      .map(({ slug }) => slug),
  };
}

/**
 * Explicit, one-time G2 catalog initialization. No call site in seed.ts.
 * Subsequent runs do not touch any SU-managed names, status, order, groups,
 * synonyms or applicability. No historical assignment/Property is updated.
 */
export async function initializeG2Catalog(
  prisma: PrismaClient,
): Promise<'initialized' | 'already-initialized'> {
  assertG2Spec();
  return prisma.$transaction(
    async (tx) => {
      // Serialize two initializers without locking tenant business records.
      // Prisma cannot deserialize PostgreSQL's void return type; return bool.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(5645002) IS NULL AS acquired`;
      const [
        features,
        existingGroups,
        existingTypes,
        existingSubtypes,
        existingSets,
        existingRules,
        existingSynonyms,
        existingSubtypeLinks,
      ] = await Promise.all([
        tx.propertyFeature.findMany({
          where: { slug: { in: expectedSlugs } },
          select: { id: true, slug: true, category: true, groupId: true },
        }),
        tx.propertyFeatureGroup.findMany({ select: { code: true } }),
        tx.propertyTypeCatalog.findMany({ select: { code: true } }),
        tx.propertySubtype.findMany({ select: { code: true } }),
        tx.propertyFeatureOptionSet.findMany({ select: { code: true } }),
        tx.propertyFeatureApplicability.count(),
        tx.propertyFeatureSynonym.count(),
        tx.propertySubtypeType.count(),
      ]);
      const ids = new Map(features.map(({ id, slug }) => [slug, id]));
      const categories = new Map(
        SEED_PROPERTY_FEATURES.map(({ slug, category }) => [slug, category]),
      );
      if (
        features.length !== expectedSlugs.length ||
        features.some(({ slug, category }) => category !== categories.get(slug))
      ) {
        throw new Error(
          'G2 preflight failed: missing or recategorized historical features.',
        );
      }
      if (existingGroups.length) {
        if (
          G2_GROUPS.some(
            ({ code }) => !existingGroups.some((group) => group.code === code),
          ) ||
          G2_PROPERTY_TYPES.some(
            ({ code }) => !existingTypes.some((type) => type.code === code),
          ) ||
          G2_SUBTYPES.some(
            ({ code }) =>
              !existingSubtypes.some((subtype) => subtype.code === code),
          ) ||
          G2_OPTION_SETS.some(
            ({ code }) => !existingSets.some((set) => set.code === code),
          ) ||
          !existingSubtypeLinks ||
          !existingRules ||
          !existingSynonyms ||
          !features.some(({ groupId }) => groupId !== null)
        ) {
          throw new Error(
            'G2 preflight failed: partially initialized presentation groups.',
          );
        }
        // Preserve even intentional SU edits that moved/unmapped a feature.
        return 'already-initialized';
      }
      if (features.some(({ groupId }) => groupId !== null)) {
        throw new Error(
          'G2 preflight failed: existing feature mapping without G2 groups.',
        );
      }
      if (
        existingTypes.length ||
        existingSubtypes.length ||
        existingSets.length ||
        existingRules ||
        existingSynonyms ||
        existingSubtypeLinks
      ) {
        throw new Error(
          'G2 preflight failed: catalog already contains partial or custom metadata.',
        );
      }

      await tx.propertyTypeCatalog.createMany({
        data: G2_PROPERTY_TYPES.map(({ code, label }, sortOrder) => ({
          code,
          label,
          sortOrder,
        })),
        skipDuplicates: true,
      });
      await tx.propertyFeatureGroup.createMany({
        data: G2_GROUPS.map(({ code, name }, sortOrder) => ({
          code,
          name,
          sortOrder,
        })),
        skipDuplicates: true,
      });
      const groups = new Map(
        (
          await tx.propertyFeatureGroup.findMany({
            where: { code: { in: G2_GROUPS.map(({ code }) => code) } },
            select: { id: true, code: true },
          })
        ).map(({ code, id }) => [code, id]),
      );
      await tx.propertyFeatureOptionSet.createMany({
        data: G2_OPTION_SETS.map(({ code, name, group }) => ({
          code,
          name,
          groupId: groups.get(group)!,
          selectionMode: PropertyFeatureSelectionMode.MULTIPLE,
        })),
        skipDuplicates: true,
      });
      const sets = new Map(
        (
          await tx.propertyFeatureOptionSet.findMany({
            where: { code: { in: G2_OPTION_SETS.map(({ code }) => code) } },
            select: { id: true, code: true },
          })
        ).map(({ code, id }) => [code, id]),
      );
      const newSubtypes = await tx.propertySubtype.createManyAndReturn({
        data: G2_SUBTYPES.map(({ code, name }, sortOrder) => ({
          code,
          name,
          sortOrder,
        })),
        skipDuplicates: true,
        select: { id: true, code: true },
      });
      await tx.propertySubtypeType.createMany({
        data: newSubtypes.flatMap(({ id, code }) =>
          G2_SUBTYPES.find((subtype) => subtype.code === code)!.types.map(
            (propertyType) => ({ subtypeId: id, propertyType }),
          ),
        ),
        skipDuplicates: true,
      });
      for (const [slug, { group, optionSet }] of Object.entries(G2_FEATURES)) {
        await tx.propertyFeature.update({
          where: { id: ids.get(slug)! },
          data: {
            groupId: groups.get(group)!,
            ...(optionSet ? { optionSetId: sets.get(optionSet)! } : {}),
          },
        });
      }
      await tx.propertyFeatureSynonym.createMany({
        data: Object.entries(G2_SYNONYMS).flatMap(([slug, terms]) =>
          terms.map((term) => ({
            featureId: ids.get(slug)!,
            term,
            normalizedTerm: term
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase(),
          })),
        ),
        skipDuplicates: true,
      });
      await tx.propertyFeatureApplicability.createMany({
        data: buildG2Applicability(ids),
        skipDuplicates: true,
      });
      return 'initialized';
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
}
