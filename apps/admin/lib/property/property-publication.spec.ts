import { describe, expect, it, vi } from "vitest";
import { detailListings, detailPrices } from "./detail-context.fixture";
import { executePublicationChanges } from "./publication-execution";
import { propertyPublicationLabel, publicationRows, type PublicationFacts } from "./property-publication";

const listing = (id: string, type: "SALE" | "RENT" | "TEMPORARY_RENT" = "SALE") => ({
  ...detailListings[0]!, id, listingType: type, publicationEnabled: false, publicationDecidedAt: null, publishedAt: null,
});
const price = (id: string) => ({ ...detailPrices[0]!, id: `price-${id}`, listingId: id });
const facts = (operations: PublicationFacts["operations"], overrides: Partial<PublicationFacts> = {}): PublicationFacts => ({
  propertyIsActive: true, imageCount: 1, hasCoverImage: true, operations, ...overrides,
});

describe("property-level publication decisions", () => {
  it("reports absent operations and missing images or cover without publishing", () => {
    expect(publicationRows(facts([]))).toEqual([]);
    expect(propertyPublicationLabel(facts([]))).toBe("Borrador");
    const noImage = publicationRows(facts([{ listing: listing("sale"), prices: [price("sale")] }], { imageCount: 0, hasCoverImage: false }));
    expect(noImage[0]?.eligible).toBe(false);
    expect(noImage[0]?.missing.map(item => item.key)).toContain("has-image");
    const noCover = publicationRows(facts([{ listing: listing("sale"), prices: [price("sale")] }], { hasCoverImage: false }));
    expect(noCover[0]?.missing.map(item => item.key)).toContain("cover-image");
  });

  it("separates eligibility from effective visibility, and never preselects a withdrawn decision", () => {
    const ready = listing("sale");
    const withdrawn = { ...listing("rent", "RENT"), publicationDecidedAt: "2026-12-27T00:00:00Z" };
    const broken = listing("temporary", "TEMPORARY_RENT");
    const rows = publicationRows(facts([
      { listing: ready, prices: [price(ready.id)] },
      { listing: withdrawn, prices: [price(withdrawn.id)] },
      { listing: broken, prices: [] },
    ]), new Set(["sale", "rent", "temporary"]));
    expect(rows.map(row => [row.eligible, row.visible, row.preselected])).toEqual([
      [true, false, true], [true, false, false], [false, false, false],
    ]);
    expect(rows[2]?.missing.map(item => item.key)).toContain("primary-price");
    expect(propertyPublicationLabel(facts([{ listing: ready, prices: [price(ready.id)] }]))).toBe("Lista para publicar");
    expect(propertyPublicationLabel(facts([{ listing: withdrawn, prices: [price(withdrawn.id)] }]))).toBe("No publicada");
    expect(propertyPublicationLabel(facts([{ listing: { ...ready, publicationEnabled: true }, prices: [price(ready.id)] }]))).toBe("Publicada");
    expect(publicationRows(facts([{ listing: ready, prices: [price(ready.id)] }]))[0]?.preselected).toBe(false);
    expect(publicationRows(facts([{ listing: { ...ready, publishedAt: "2026-12-27T00:00:00Z" }, prices: [price(ready.id)] }]),
      new Set(["sale"]))[0]?.preselected).toBe(false);
  });

  it("keeps commercial statuses independent of publication: reserved/closed need no price, drafts/suspended/paused cannot publish", () => {
    const entries = ["RESERVED", "CLOSED", "DRAFT", "SUSPENDED", "PAUSED"] as const;
    const rows = publicationRows(facts(entries.map((status, index) => ({ listing: { ...listing(`id-${index}`), status }, prices: [] }))));
    expect(rows.map(row => row.eligible)).toEqual([true, true, false, false, false]);
    expect(publicationRows(facts([{ listing: { ...listing("sale"), publicationEnabled: true }, prices: [price("sale")] }],
      { propertyIsActive: false }))[0]?.visible).toBe(false);
  });

  it("publishes only the explicitly selected eligible operation and keeps the other untouched", async () => {
    let current = facts([{ listing: listing("sale"), prices: [price("sale")] }, { listing: listing("rent", "RENT"), prices: [price("rent")] }]);
    const mutate = vi.fn(async ({ listingId, enabled }: { listingId: string; enabled: boolean }) => {
      current = { ...current, operations: current.operations.map(row => row.listing.id === listingId ?
        { ...row, listing: { ...row.listing, publicationEnabled: enabled } } : row) };
      return { ok: true };
    });
    const reload = vi.fn(async () => current);
    const publish = await executePublicationChanges(current, [{ listingId: "sale", enabled: true }], mutate, reload);
    expect(publish.outcomes.map(item => item.status)).toEqual(["updated"]);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(publicationRows(publish.facts).map(row => row.visible)).toEqual([true, false]);
    const withdraw = await executePublicationChanges(current, [{ listingId: "sale", enabled: false }], mutate, reload);
    expect(withdraw.outcomes[0]?.status).toBe("updated");
    expect(publicationRows(withdraw.facts).every(row => !row.visible)).toBe(true);
  });

  it("reconciles partial failures and retries only the remaining operation, without false global success", async () => {
    let current = facts([{ listing: listing("sale"), prices: [price("sale")] }, { listing: listing("rent", "RENT"), prices: [price("rent")] }]);
    let failRent = true;
    const mutate = vi.fn(async ({ listingId, enabled }: { listingId: string; enabled: boolean }) => {
      if (listingId === "rent" && failRent) return { ok: false, error: "Sin conexión" };
      current = { ...current, operations: current.operations.map(row => row.listing.id === listingId ?
        { ...row, listing: { ...row.listing, publicationEnabled: enabled } } : row) };
      return { ok: true };
    });
    const changes = [{ listingId: "sale", enabled: true }, { listingId: "rent", enabled: true }];
    const first = await executePublicationChanges(current, changes, mutate, async () => current);
    expect(first.outcomes.map(item => item.status)).toEqual(["updated", "failed"]);
    expect(publicationRows(first.facts).map(row => row.visible)).toEqual([true, false]);
    failRent = false;
    const retry = await executePublicationChanges(first.facts, [{ listingId: "rent", enabled: true }], mutate, async () => current);
    expect(retry.outcomes[0]?.status).toBe("updated");
    expect(publicationRows(retry.facts).map(row => row.visible)).toEqual([true, true]);
    expect(mutate).toHaveBeenCalledTimes(3);
    const removeAll = await executePublicationChanges(retry.facts, changes.map(item => ({ ...item, enabled: false })), mutate, async () => current);
    expect(removeAll.outcomes.map(item => item.status)).toEqual(["updated", "updated"]);
    expect(publicationRows(removeAll.facts).every(row => !row.visible)).toBe(true);
  });

  it("reconciles a lost response and stops further writes when the result cannot be checked", async () => {
    const initial = facts([{ listing: listing("sale"), prices: [price("sale")] }, { listing: listing("rent", "RENT"), prices: [price("rent")] }]);
    const afterCommit = { ...initial, operations: initial.operations.map((row, index) => index === 0 ?
      { ...row, listing: { ...row.listing, publicationEnabled: true } } : row) };
    const lost = await executePublicationChanges(initial, [{ listingId: "sale", enabled: true }],
      async () => { throw new Error("lost response"); }, async () => afterCommit);
    expect(lost.outcomes[0]?.status).toBe("updated");
    const mutate = vi.fn(async () => ({ ok: false }));
    const unknown = await executePublicationChanges(initial,
      [{ listingId: "sale", enabled: true }, { listingId: "rent", enabled: true }], mutate,
      async () => { throw new Error("read unavailable"); });
    expect(unknown.outcomes.map(item => item.status)).toEqual(["uncertain"]);
    expect(mutate).toHaveBeenCalledTimes(1);
  });
});
