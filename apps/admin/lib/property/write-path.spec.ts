/* eslint-disable turbo/no-undeclared-env-vars */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactNode } from "react";
import { writeFileSync } from "node:fs";
import { detailProperty } from "./detail-context.fixture";
import type { AdminProperty } from "@/lib/api/types/property";

// Executes the actual form handlers, actions and HTTP serializers. Hooks and
// transport are controlled seams; this does not measure React/Next or network time.
const harness = vi.hoisted(() => ({
  states: [] as unknown[],
  cursor: 0,
  pending: undefined as Promise<void> | undefined,
  writes: [] as {
    path: string;
    method: string;
    body: Record<string, unknown>;
  }[],
  invalidations: [] as string[],
  refreshes: 0,
  pushes: [] as string[],
  property: {} as Record<string, unknown>,
  failMethod: null as string | null,
  failPath: null as string | null,
  listingCounter: 0,
  savingRef: { current: false },
  listings: [] as { id: string; listingType: string; status: "DRAFT" | "CLOSED" }[],
  prices: [] as { id: string; listingId: string; currency: string; amount: number; label: string | null; isPrimary: boolean }[],
  failAfterCommit: false,
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => {
    const index = harness.cursor++;
    if (!(index in harness.states))
      harness.states[index] =
        typeof initial === "function" ? initial() : initial;
    return [
      harness.states[index],
      (value: unknown) => {
        harness.states[index] =
          typeof value === "function" ? value(harness.states[index]) : value;
      },
    ];
  },
  useTransition: () => [
    false,
    (callback: () => Promise<void>) => {
      harness.pending = callback();
    },
  ],
  useRef: () => harness.savingRef,
  useCallback: (callback: unknown) => callback,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => harness.refreshes++, push: (path: string) => harness.pushes.push(path) }),
}));
vi.mock("next/cache", () => ({
  revalidatePath: (path: string) => harness.invalidations.push(path),
}));
vi.mock("@repo/ui/toast", () => ({
  useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }),
}));
vi.mock("@/lib/api/client", () => ({
  ApiError: class extends Error {},
  apiFetch: async (path: string, options: { method?: string; body?: string }) => {
    if (path.endsWith("/detail-context")) return {
      property: harness.property,
      operations: harness.listings.map(listing => ({ listing, prices: harness.prices.filter(price => price.listingId === listing.id) })),
    };
    const body = JSON.parse(options.body ?? "{}");
    harness.writes.push({ path, method: options.method ?? "GET", body });
    if ((options.method === harness.failMethod || path === harness.failPath) && !harness.failAfterCommit)
      throw new Error("Fixture write failed");
    if (options.method === "PATCH") Object.assign(harness.property, body);
    if (path.startsWith("/property-listings/") && options.method === "PATCH") {
      const listing = harness.listings.find(item => path.endsWith(item.id));
      if (listing && body.status) listing.status = body.status;
    }
    if (path === "/property-listings" && options.method === "POST") {
      const id = `listing-${++harness.listingCounter}`;
      harness.listings.push({ id, listingType: body.listingType as string, status: "DRAFT" });
      if (path === harness.failPath) throw new Error("Response lost after commit");
      return { id };
    }
    if (path === "/property-prices" && options.method === "POST") {
      harness.prices.push({ id: `price-${harness.prices.length + 1}`, listingId: body.listingId as string, currency: body.currency as string, amount: body.amount as number, label: body.label as string ?? null, isPrimary: !harness.prices.some(price => price.listingId === body.listingId) });
      if (path === harness.failPath) throw new Error("Response lost after commit");
      return { id: harness.prices.at(-1)!.id };
    }
    return { ...harness.property };
  },
}));

import { PropertyForm } from "@/components/property/property-form";
import { emptyPropertyFormValues } from "@/lib/property/form";
import { emptyCommercialDraft } from "@/lib/property/commercial-drafts";

const catalog = ["cochera-fija", "cochera-cubierta", "pileta"].map(
  (slug, i) => ({
    id: `feature-${i}`,
    slug,
    name: slug,
    category: "GENERAL" as const,
    isActive: true,
    sortOrder: i,
    createdAt: "",
    updatedAt: "",
  }),
);
const assignments = [catalog[0]!, catalog[2]!].map((feature) => ({
  featureId: feature.id,
  slug: feature.slug,
  name: feature.name,
  category: feature.category,
  value: feature.slug === "pileta" ? "Compartida" : null,
}));

function nodes(node: ReactNode): Record<string, unknown>[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  return [node.props, ...nodes(node.props.children)];
}
const checkboxes = (node: ReactNode) => nodes(node).filter(props => typeof props.checked === "boolean" && typeof props.onChange === "function");

const reports: unknown[] = [];
describe("Property write path A–D", () => {
  beforeEach(() => {
    harness.states = [];
    harness.cursor = 0;
    harness.writes = [];
    harness.invalidations = [];
    harness.refreshes = 0;
    harness.pushes = [];
    harness.failMethod = null;
    harness.failPath = null;
    harness.listingCounter = 0;
    harness.listings = [];
    harness.prices = [];
    harness.failAfterCommit = false;
    harness.savingRef.current = false;
  });
  it("uses the existing create ID when publication is requested again, without enabling web visibility", async () => {
    harness.property = { id: "created-property" };
    harness.cursor = 0;
    PropertyForm({ mode: "create" });
    harness.states[0] = {
      ...emptyPropertyFormValues(), title: "Casa de prueba", slug: "casa-de-prueba", propertyType: "HOUSE",
      countryId: "ar", provinceId: "province", departmentId: "department", localityId: "locality", localityName: "Localidad",
    };
    harness.cursor = 0;
    let tree = PropertyForm({ mode: "create" });
    const beforePublish = nodes(tree).find(props => typeof props.onSave === "function")!.onSave as () => Promise<string | null>;
    expect(await beforePublish()).toBe("created-property");
    expect(harness.writes.filter(write => write.method === "POST" && write.path === "/properties")).toHaveLength(1);
    expect(harness.writes.some(write => write.body.publicationEnabled === true)).toBe(false);
    harness.cursor = 0;
    tree = PropertyForm({ mode: "create" });
    expect(await (nodes(tree).find(props => typeof props.onSave === "function")!.onSave as () => Promise<string | null>)()).toBe("created-property");
    expect(harness.writes.filter(write => write.method === "POST" && write.path === "/properties")).toHaveLength(1);
  });
  it("retains the created property route when its feature PUT cannot reach the API", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    harness.property = { id: "created-property" };
    harness.failMethod = "PUT";
    harness.cursor = 0;
    PropertyForm({ mode: "create", featureCatalog: catalog });
    harness.states[0] = {
      ...emptyPropertyFormValues(),
      title: "Cochera de prueba",
      slug: "cochera-de-prueba",
      propertyType: "GARAGE",
      countryId: "ar",
      provinceId: "province",
      departmentId: "department",
      localityId: "locality",
      localityName: "Localidad",
    };
    harness.cursor = 0;
    const tree = PropertyForm({ mode: "create", featureCatalog: catalog });
    const submit = nodes(tree).find(props => typeof props.onSubmit === "function")!;
    (submit.onSubmit as (event: { preventDefault: () => void }) => void)({ preventDefault: () => {} });
    await harness.pending;
    expect(harness.writes.map(write => write.method)).toEqual(["POST", "PUT"]);
    expect(harness.pushes).toEqual([]);
    expect(harness.states[9]).toBe("created-property");
    expect(harness.refreshes).toBe(0);
    log.mockRestore();
  });
  it("continues to images after creating the draft without creating a second property", async () => {
    harness.property = { id: "created-property" };
    harness.cursor = 0;
    PropertyForm({ mode: "create", featureCatalog: catalog });
    harness.states[0] = {
      ...emptyPropertyFormValues(), title: "Cochera de prueba", slug: "cochera-de-prueba",
      propertyType: "GARAGE", countryId: "ar", provinceId: "province",
      departmentId: "department", localityId: "locality", localityName: "Localidad",
    };
    harness.cursor = 0;
    const tree = PropertyForm({ mode: "create", featureCatalog: catalog });
    const tab = nodes(tree).find(props => props.ariaLabel === "Secciones de la propiedad")!;
    (tab.onChange as (value: string) => void)("images");
    await harness.pending;
    expect(harness.writes.filter(write => write.method === "POST")).toHaveLength(1);
    expect(harness.writes.some(write => write.path.includes("/listings"))).toBe(false);
    expect(harness.pushes).toEqual(["/propiedades/created-property/imagenes"]);
  });
  it("creates the draft through the primary footer action without enabling publication", async () => {
    harness.property = { id: "created-property" };
    PropertyForm({ mode: "create" });
    harness.states[0] = {
      ...emptyPropertyFormValues(), title: "Casa de prueba", slug: "casa-de-prueba", propertyType: "HOUSE",
      countryId: "ar", provinceId: "province", departmentId: "department", localityId: "locality", localityName: "Localidad",
    };
    harness.cursor = 0;
    const tree = PropertyForm({ mode: "create" });
    const advance = nodes(tree).find(props => props.children === "Cargar imágenes")!;
    (advance.onClick as () => void)();
    await harness.pending;
    expect(harness.writes.filter(write => write.path === "/properties" && write.method === "POST")).toHaveLength(1);
    expect(harness.writes.every(write => !Object.hasOwn(write.body, "publicationEnabled"))).toBe(true);
    expect(harness.pushes).toEqual(["/propiedades/created-property/imagenes"]);
  });
  it("does not retry an uncertain property creation until the user checks the list", async () => {
    harness.property = { id: "created-property" };
    harness.failPath = "/properties";
    PropertyForm({ mode: "create" });
    harness.states[0] = { ...emptyPropertyFormValues(), title: "Casa de prueba", slug: "casa-de-prueba", propertyType: "HOUSE",
      countryId: "ar", provinceId: "province", departmentId: "department", localityId: "locality", localityName: "Localidad" };
    harness.cursor = 0;
    let tree = PropertyForm({ mode: "create" });
    (nodes(tree).find(props => props.ariaLabel === "Secciones de la propiedad")!.onChange as (value: string) => void)("images");
    await harness.pending;
    expect(harness.states[10]).toBe(true);
    harness.cursor = 0;
    tree = PropertyForm({ mode: "create" });
    (nodes(tree).find(props => props.ariaLabel === "Secciones de la propiedad")!.onChange as (value: string) => void)("images");
    expect(harness.writes.filter(write => write.path === "/properties")).toHaveLength(1);
    expect(harness.pushes).toEqual([]);
  });
  it("creates independent draft operations and prices after the property, then opens images", async () => {
    harness.property = { id: "created-property" };
    PropertyForm({ mode: "create", featureCatalog: catalog });
    harness.states[0] = {
      ...emptyPropertyFormValues(), title: "Cochera de prueba", slug: "cochera-de-prueba",
      propertyType: "GARAGE", countryId: "ar", provinceId: "province",
      departmentId: "department", localityId: "locality", localityName: "Localidad",
    };
    harness.states[8] = [
       { ...emptyCommercialDraft("first"), values: { ...emptyCommercialDraft("first").values, listingType: "SALE" }, prices: [{ amount: "120000", currency: "USD", label: "" }, { amount: "130000", currency: "ARS", label: "" }] },
      { ...emptyCommercialDraft("additional"), values: { ...emptyCommercialDraft("additional").values, listingType: "RENT" } },
    ];
    harness.cursor = 0;
    const tree = PropertyForm({ mode: "create", featureCatalog: catalog });
    const tab = nodes(tree).find(props => props.ariaLabel === "Secciones de la propiedad")!;
    (tab.onChange as (value: string) => void)("images");
    await harness.pending;
    expect(harness.writes.map(write => write.path)).toEqual(["/properties", "/properties/created-property/features", "/property-listings", "/property-prices", "/property-prices", "/property-listings"]);
    expect(harness.writes.filter(write => write.path === "/property-listings").map(write => write.body.listingType)).toEqual(["SALE", "RENT"]);
    expect(harness.writes.filter(write => write.path === "/property-prices").map(write => write.body.currency)).toEqual(["USD", "ARS"]);
    expect(harness.writes.filter(write => write.path === "/property-prices").map(write => write.body.listingId)).toEqual(["listing-1", "listing-1"]);
    expect(harness.pushes).toEqual(["/propiedades/created-property/imagenes"]);
  });
  it("keeps the draft on a failed price and resumes it without another property or listing POST", async () => {
    harness.property = { id: "created-property" };
    harness.failPath = "/property-prices";
    PropertyForm({ mode: "create", featureCatalog: catalog });
    harness.states[0] = {
      ...emptyPropertyFormValues(), title: "Cochera de prueba", slug: "cochera-de-prueba",
      propertyType: "GARAGE", countryId: "ar", provinceId: "province",
      departmentId: "department", localityId: "locality", localityName: "Localidad",
    };
    harness.states[8] = [{ ...emptyCommercialDraft("first"), values: { ...emptyCommercialDraft("first").values, listingType: "SALE" }, prices: [{ amount: "120000", currency: "USD", label: "Contado" }] }];
    harness.cursor = 0;
    const submit = nodes(PropertyForm({ mode: "create", featureCatalog: catalog })).find(props => typeof props.onSubmit === "function")!;
    (submit.onSubmit as (event: { preventDefault: () => void }) => void)({ preventDefault: () => {} });
    await harness.pending;
    expect(harness.writes.filter(write => write.path === "/properties")).toHaveLength(1);
    expect(harness.writes.filter(write => write.path === "/property-listings")).toHaveLength(1);
    expect(harness.pushes).toEqual([]);
    expect(harness.states[9]).toBe("created-property");
    harness.failPath = null;
    harness.cursor = 0;
    const retry = PropertyForm({ mode: "create", featureCatalog: catalog });
    (nodes(retry).find(props => props.ariaLabel === "Secciones de la propiedad")!.onChange as (value: string) => void)("images");
    await harness.pending;
    expect(harness.writes.filter(write => write.path === "/properties")).toHaveLength(1);
    expect(harness.writes.filter(write => write.path === "/property-listings")).toHaveLength(1);
    expect(harness.writes.filter(write => write.path === "/property-prices")).toHaveLength(2);
    expect(harness.pushes).toEqual(["/propiedades/created-property/imagenes"]);
  });
  it("reconciles a price response lost after commit before navigating, without a second price", async () => {
    harness.property = { id: "created-property" };
    harness.failPath = "/property-prices";
    harness.failAfterCommit = true;
    PropertyForm({ mode: "create", featureCatalog: catalog });
    harness.states[0] = { ...emptyPropertyFormValues(), title: "Casa de prueba", slug: "casa-de-prueba", propertyType: "HOUSE",
      countryId: "ar", provinceId: "province", departmentId: "department", localityId: "locality", localityName: "Localidad" };
    harness.states[8] = [{ ...emptyCommercialDraft("first"), values: { ...emptyCommercialDraft("first").values, listingType: "SALE" }, prices: [{ amount: "120000", currency: "USD", label: "Contado" }] }];
    harness.cursor = 0;
    const tree = PropertyForm({ mode: "create", featureCatalog: catalog });
    (nodes(tree).find(props => props.ariaLabel === "Secciones de la propiedad")!.onChange as (value: string) => void)("images");
    await harness.pending;
    expect(harness.pushes).toEqual([]);
    expect(harness.prices).toHaveLength(1);
    harness.failPath = null;
    harness.cursor = 0;
    const retry = PropertyForm({ mode: "create", featureCatalog: catalog });
    (nodes(retry).find(props => props.ariaLabel === "Secciones de la propiedad")!.onChange as (value: string) => void)("images");
    await harness.pending;
    expect(harness.writes.filter(write => write.path === "/property-prices")).toHaveLength(1);
    expect(harness.writes.filter(write => write.path === "/property-listings")).toHaveLength(1);
    expect(harness.pushes).toEqual(["/propiedades/created-property/imagenes"]);
  });
  it("saves changes before entering images on edit and never changes isActive", async () => {
    const property = { ...detailProperty, provinceId: "province-1", localityId: "locality-1" };
    harness.property = { ...property };
    const render = () => { harness.cursor = 0; return PropertyForm({ mode: "edit", property }); };
    let tree = render();
    const title = nodes(tree).find(props => props.value === property.title)!;
    (title.onChange as (event: { target: { value: string } }) => void)({ target: { value: "Título actualizado" } });
    harness.failMethod = "PATCH";
    tree = render();
    (nodes(tree).find(props => props.ariaLabel === "Secciones de la propiedad")!.onChange as (value: string) => void)("images");
    await harness.pending;
    expect(harness.pushes).toEqual([]);
    expect(harness.states[0]).toMatchObject({ title: "Título actualizado" });
    harness.failMethod = null;
    tree = render();
    (nodes(tree).find(props => props.ariaLabel === "Secciones de la propiedad")!.onChange as (value: string) => void)("images");
    await harness.pending;
    expect(harness.pushes).toEqual(["/propiedades/property-1/imagenes"]);
    expect(harness.writes.filter(write => write.method === "PATCH").at(-1)?.body).toEqual({ title: "Título actualizado" });
    expect(harness.writes.every(write => !Object.hasOwn(write.body, "isActive"))).toBe(true);
  });
  it.each(["A-title", "B-geo", "C-attributes", "D-description"])(
    "%s",
    async (scenario) => {
      const property: AdminProperty = {
        ...detailProperty,
        propertyType:
          scenario.startsWith("C") || scenario.startsWith("D")
            ? "GARAGE"
            : "HOUSE",
        internalCode: "REF-1",
        assignedToId: "user-1",
        countryId: "country-1",
        provinceId: "province-1",
        localityId: "locality-1",
        neighborhoodId: "neighborhood-1",
        provinceName: "Province",
        localityName: "City",
        neighborhoodName: "Neighborhood",
        neighborhood: "Neighborhood",
        postalCode: "1000",
      };
      harness.property = { ...property };
      const render = () => {
        harness.cursor = 0;
        return PropertyForm({
          mode: "edit",
          property,
          featureCatalog: catalog,
          featureAssignments:
            property.propertyType === "GARAGE" ? assignments : [],
        });
      };
      let tree = render();
      if (scenario === "A-title" || scenario === "D-description") {
        const original =
          scenario === "A-title" ? property.title : property.description;
        const field = nodes(tree).find((props) => props.value === original)!;
        (field.onChange as (e: unknown) => void)({
          target: { value: "Updated text" },
        });
      } else if (scenario === "B-geo") {
        const field = nodes(tree).find(
          (props) =>
            typeof props.value === "object" &&
            props.value !== null &&
            "provinceId" in props.value,
        )!;
        (field.onChange as (value: unknown) => void)({
          countryId: "country-1",
          provinceId: "province-2",
          provinceName: "Province 2",
          departmentId: "department-2",
          departmentName: "Department 2",
          localityId: "locality-2",
          localityName: "City 2",
          neighborhoodId: "",
          neighborhoodName: "",
        });
      } else {
        const field = checkboxes(tree)[3]!;
        (field.onChange as (e: unknown) => void)({ target: { checked: true } });
      }
      tree = render();
      tree.props.onSubmit({ preventDefault() {} } as never);
      await harness.pending;
       const propertyWrite = harness.writes.find(write => write.method === "PATCH");
       expect(propertyWrite?.body ?? {}).not.toHaveProperty("isActive");
      if (scenario === "A-title")
        expect(harness.property.title).toBe("Updated text");
      if (scenario === "D-description")
        expect(harness.property.description).toBe("Updated text");
      reports.push({
        scenario,
        initial: property,
        writes: harness.writes,
         fields: Object.keys(propertyWrite?.body ?? {}).length,
        serverActions: harness.writes.length,
        invalidations: harness.invalidations,
        refreshes: harness.refreshes,
      });
      console.info(JSON.stringify(reports.at(-1)));
      // Optional artifact export; no application instrumentation or DB access.
      if (process.env.PROPERTY_WRITE_REPORT)
        writeFileSync(
          process.env.PROPERTY_WRITE_REPORT,
          JSON.stringify(reports, null, 2),
        );

      if (process.env.PROPERTY_WRITE_BASELINE === "1") return;
      const expectedFields = {
        "A-title": 1,
        "B-geo": 10,
        "C-attributes": 0,
        "D-description": 1,
      };
       expect(Object.keys(propertyWrite?.body ?? {})).toHaveLength(
        expectedFields[scenario as keyof typeof expectedFields],
      );
      if (scenario === "B-geo")
         expect(propertyWrite!.body).toMatchObject({
          countryId: "country-1",
          departmentId: "department-2",
          localityId: "locality-2",
          postalCode: "1000",
        });
      expect(
        harness.writes.filter((write) => write.method === "PUT"),
      ).toHaveLength(scenario === "C-attributes" ? 1 : 0);
      expect(harness.refreshes).toBe(0);
      if (scenario === "C-attributes")
         expect(harness.writes[0]!.body).toEqual({
          features: [
            { featureId: "feature-2", value: "Compartida" },
            { featureId: "feature-0" },
            { featureId: "feature-1" },
          ],
        });

      // Same mounted form after save: new values remain visible, and a second save
      // must not re-send the previous changes or replace attributes again.
      tree = render();
      if (scenario === "A-title" || scenario === "D-description") {
        expect(
          nodes(tree).some((props) => props.value === "Updated text"),
        ).toBe(true);
      }
      harness.writes = [];
      tree.props.onSubmit({ preventDefault() {} } as never);
      await harness.pending;
       expect(harness.writes).toEqual([]);
    },
  );

  it("preserves the failed attribute draft and retries only the failed part", async () => {
    harness.property = { ...detailProperty };
    const property = {
      ...detailProperty,
      propertyType: "GARAGE" as const,
      provinceId: "province-1",
      localityId: "locality-1",
    };
    const render = () => {
      harness.cursor = 0;
      return PropertyForm({
        mode: "edit",
        property,
        featureCatalog: catalog,
        featureAssignments: assignments,
      });
    };
    let tree = render();
    const title = nodes(tree).find((props) => props.value === property.title)!;
    (title.onChange as (e: unknown) => void)({
      target: { value: "Persisted title" },
    });
    const checkbox = checkboxes(tree)[3]!;
    (checkbox.onChange as (e: unknown) => void)({ target: { checked: true } });
    harness.failMethod = "PUT";
    tree = render();
    tree.props.onSubmit({ preventDefault() {} } as never);
    await harness.pending;
    expect(harness.property.title).toBe("Persisted title");
    expect(harness.refreshes).toBe(0);
    harness.failMethod = null;
    harness.writes = [];
    tree = render();
    tree.props.onSubmit({ preventDefault() {} } as never);
    await harness.pending;
     expect(harness.writes.map(write => write.method)).toEqual(["PUT"]);
  });

  it("never attempts the PUT after a denied PATCH", async () => {
    const property = {
      ...detailProperty,
      propertyType: "GARAGE" as const,
      provinceId: "province-1",
      localityId: "locality-1",
    };
    const render = () => {
      harness.cursor = 0;
      return PropertyForm({
        mode: "edit",
        property,
        featureCatalog: catalog,
        featureAssignments: assignments,
      });
    };
     const initial = render();
     const title = nodes(initial).find(props => props.value === property.title)!;
     (title.onChange as (event: { target: { value: string } }) => void)({ target: { value: "Changed title" } });
     const checkbox = checkboxes(initial)[3]!;
    (checkbox.onChange as (e: unknown) => void)({ target: { checked: true } });
    harness.failMethod = "PATCH";
    render().props.onSubmit({ preventDefault() {} } as never);
    await harness.pending;
    expect(harness.writes).toHaveLength(1);
    expect(harness.invalidations).toHaveLength(0);
    expect(harness.refreshes).toBe(0);
  });
});
