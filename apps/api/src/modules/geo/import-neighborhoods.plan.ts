import { createSearch, createSlug } from '@repo/geo-text';

export type PilotNeighborhood = {
  name: string;
  /** Optional explicit catalog identity; a source code alone cannot override it. */
  parentLocalityId?: string;
  province: string;
  department: string;
  locality: string;
  parentUtaCode: string;
  source: string;
  objectType: string;
  externalId: string;
  datasetVersion: string;
  sourceReference: string;
  license: string | null;
  evidence: Record<string, unknown>;
};

export type PilotParent = {
  id: string;
  name: string;
  department: string;
  province: string;
  utaCode: string;
  catalogStatus: string;
};

export type ExistingNeighborhood = {
  id: string;
  localityId: string;
  name: string;
  slug: string;
};
export type ExistingExternal = {
  id: string;
  source: string;
  objectType: string;
  externalId: string;
  datasetVersion: string;
  targets: Array<{
    neighborhoodId: string | null;
    relation: string;
    status: string;
  }>;
};

export function planNeighborhoods(input: {
  rows: PilotNeighborhood[];
  parents: PilotParent[];
  neighborhoods: ExistingNeighborhood[];
  externals: ExistingExternal[];
}) {
  const parents = new Map<string, PilotParent[]>();
  for (const p of input.parents)
    parents.set(p.utaCode, [...(parents.get(p.utaCode) ?? []), p]);
  const byKey = new Map<string, ExistingNeighborhood[]>();
  const slugs = new Set<string>();
  for (const n of input.neighborhoods) {
    const key = `${n.localityId}:${createSearch(n.name)}`;
    byKey.set(key, [...(byKey.get(key) ?? []), n]);
    slugs.add(`${n.localityId}:${n.slug}`);
  }
  const externalKey = (
    r: Pick<
      PilotNeighborhood,
      'source' | 'objectType' | 'externalId' | 'datasetVersion'
    >,
  ) => JSON.stringify([r.source, r.objectType, r.externalId, r.datasetVersion]);
  const external = new Map(input.externals.map((r) => [externalKey(r), r]));
  const bySourceIdentity = new Map<string, ExistingExternal[]>();
  for (const e of input.externals) {
    const key = JSON.stringify([e.source, e.objectType, e.externalId]);
    bySourceIdentity.set(key, [...(bySourceIdentity.get(key) ?? []), e]);
  }
  const seen = new Set<string>();
  const seenNames = new Set<string>();
  return input.rows.map((row) => {
    const parent = parents.get(row.parentUtaCode) ?? [];
    const key = externalKey(row);
    const name = createSearch(row.name);
    const candidates =
      parent.length === 1 ? (byKey.get(`${parent[0].id}:${name}`) ?? []) : [];
    const linked = external.get(key);
    const sameSourceIdentity =
      bySourceIdentity.get(
        JSON.stringify([row.source, row.objectType, row.externalId]),
      ) ?? [];
    const slug = createSlug(row.name);
    let reason: string | null = null;
    if (
      !row.name.trim() ||
      !row.externalId ||
      !row.sourceReference ||
      !Object.keys(row.evidence).length
    )
      reason = 'INCOMPLETE_EVIDENCE';
    else if (seen.has(key)) reason = 'DUPLICATE_SOURCE_IN_BATCH';
    else if (parent.length === 1 && seenNames.has(`${parent[0].id}:${name}`))
      reason = 'DUPLICATE_NAME_IN_BATCH';
    else if (
      parent.length !== 1 ||
      (row.parentLocalityId && parent[0].id !== row.parentLocalityId) ||
      parent[0].catalogStatus !== 'V2_SELECTABLE' ||
      createSearch(parent[0].name) !== createSearch(row.locality) ||
      createSearch(parent[0].department) !== createSearch(row.department) ||
      createSearch(parent[0].province) !== createSearch(row.province)
    )
      reason = 'UNACCREDITED_PARENT';
    else if (name === createSearch(row.locality))
      reason = 'LOCALITY_NOT_NEIGHBORHOOD';
    else if (sameSourceIdentity.some((r) => r.id !== linked?.id))
      reason = 'SOURCE_VERSION_REQUIRES_REVIEW';
    else if (candidates.length > 1) reason = 'DUPLICATE_NAME_IN_PARENT';
    else if (
      linked?.targets.some(
        (t) =>
          t.status === 'REJECTED' ||
          t.neighborhoodId !== candidates[0]?.id ||
          t.relation !== 'IDENTITY',
      )
    )
      reason = 'EXTERNAL_ID_CONFLICT';
    else if (linked && (linked.targets.length !== 1 || candidates.length !== 1))
      reason = 'EXTERNAL_ID_CONFLICT';
    else if (!linked && candidates.length)
      reason = 'NAME_CONFLICT_REQUIRES_REVIEW';
    else if (!linked && slugs.has(`${parent[0].id}:${slug}`))
      reason = 'SLUG_CONFLICT';
    seen.add(key);
    if (parent.length === 1) seenNames.add(`${parent[0].id}:${name}`);
    return {
      row,
      parentId: parent.length === 1 ? parent[0].id : null,
      slug,
      operation: reason ? 'QUARANTINE' : linked ? 'SKIP' : 'INSERT',
      reason:
        reason ??
        (linked
          ? 'SOURCE_ALREADY_LINKED'
          : 'PILOT_SOURCE_AND_PARENT_ACCREDITED'),
    } as const;
  });
}
