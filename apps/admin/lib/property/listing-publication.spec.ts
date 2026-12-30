import {
  createElement,
  type ReactNode,
  type FormEvent,
  isValidElement,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@repo/ui/toast";
import { PropertyCommercializationView } from "@/components/property/property-commercialization-view";
import { PropertyListingRequirements } from "@/components/property/property-publishability-panel";
import {
  PropertyListingCommercialPanel,
  type PropertyListingCommercialPanelProps,
} from "@/components/property/property-listing-commercial-panel";
import {
  detailListings,
  detailPrices,
  detailProperty,
} from "./detail-context.fixture";
import { listingActivationChecklist } from "./listing-activation";
import {
  mapApiPublishabilityToListing,
  buildPropertyPublishabilitySummary,
} from "./publishability";
import { evaluateListingPublishability } from "@repo/property-rules";
import { buildPropertyExecutiveSnapshot } from "./property-executive";
import { applyListingMutation } from "./commercialization-state";

const state = vi.hoisted(() => ({
  refresh: vi.fn(),
  update: vi.fn(),
  close: vi.fn(),
  replace: vi.fn(),
  edit: "",
  tasks: [] as Promise<void>[],
  submit: null as null | ((event: FormEvent<HTMLFormElement>) => void),
  panel: null as PropertyListingCommercialPanelProps | null,
  menus: [] as Array<{ ariaLabel: string; items: Array<{ label: string; disabled?: boolean; onSelect: () => void }> }>,
}));
vi.mock("@repo/ui/dropdown-menu", () => ({
  DropdownMenu: ({ trigger, ariaLabel, items }: { trigger: ReactNode; ariaLabel: string; items: Array<{ label: string; disabled?: boolean; onSelect: () => void }> }) => {
    state.menus.push({ ariaLabel, items });
    return trigger;
  },
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useTransition: () => [
    false,
    (callback: () => Promise<void>) => {
      state.tasks.push(callback());
    },
  ],
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: state.refresh, replace: state.replace }),
  usePathname: () => "/propiedades/p/publicaciones",
  useSearchParams: () =>
    new URLSearchParams(state.edit ? { edit: state.edit } : {}),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) =>
    createElement("a", { href }, children),
}));
vi.mock("@/lib/api/commercialization-client", () => ({
  updateListingCommercializationClient: state.update,
  closeListingCommercializationClient: state.close,
  markPricePrimaryCommercializationClient: vi.fn(),
  deletePriceCommercializationClient: vi.fn(),
}));
vi.mock("@repo/ui/side-panel", () => {
  const Wrapper = ({ children }: { children: ReactNode }) =>
    createElement("div", null, children);
  return {
    SidePanel: ({ open, children }: { open: boolean; children: ReactNode }) =>
      open ? createElement(Wrapper, null, children) : null,
    SidePanelContent: ({ children }: { children: ReactNode }) => {
      const form = (Array.isArray(children) ? children : [children]).find(
        child => isValidElement<{ formId?: string }>(child) && child.props.formId === "listing-commercial-form",
      );
      if (isValidElement<{ onSubmit?: typeof state.submit }>(form)) state.submit = form.props.onSubmit ?? null;
      return createElement(Wrapper, null, children);
    },
    SidePanelHeader: Wrapper,
    SidePanelFooter: Wrapper,
    SidePanelTitle: Wrapper,
    SidePanelDescription: Wrapper,
  };
});
vi.mock(
  "@/components/property/property-listing-commercial-panel",
  async (original) => {
    const actual =
      await original<
        typeof import("@/components/property/property-listing-commercial-panel")
      >();
    return {
      ...actual,
      PropertyListingCommercialPanel: (
        props: PropertyListingCommercialPanelProps,
      ) => {
        state.panel = props;
        return createElement(actual.PropertyListingCommercialPanel, props);
      },
    };
  },
);

const facts = { propertyIsActive: true, imageCount: 1, hasCoverImage: true };
const sale = { ...detailListings[0]!, status: "DRAFT" as const, publicationEnabled: false };
const rent = {
  ...detailListings[0]!,
  id: "rent",
  listingType: "RENT" as const,
  status: "PAUSED" as const,
  publicationEnabled: true,
};
const prices = [{ ...detailPrices[0]!, listingId: sale.id, isPrimary: true }];
const props = (): PropertyListingCommercialPanelProps => ({
  open: true,
  onClose: vi.fn(),
  propertyId: detailProperty.id,
  propertySlug: detailProperty.slug,
  listing: sale,
  prices,
  activationFacts: facts,
  onListingSaved: vi.fn(),
  onPricesSaved: vi.fn(),
  onPricesUpdated: vi.fn(),
});
function renderPanel(
  overrides: Partial<PropertyListingCommercialPanelProps> = {},
) {
  const input = { ...props(), ...overrides };
  const html = renderToStaticMarkup(
    createElement(
      ToastProvider,
      null,
      createElement(PropertyListingCommercialPanel, input),
    ),
  );
  return { input, html };
}
function publishability(
  listing = {
    ...sale,
    status: "ACTIVE" as (typeof detailListings)[number]["status"],
  },
) {
  return mapApiPublishabilityToListing(
    detailProperty,
    listing,
    evaluateListingPublishability({
      ...facts,
      listingStatus: listing.status,
      publicationEnabled: listing.publicationEnabled,
      hasPrimaryPrice: true,
    }),
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  state.tasks = [];
  state.submit = null;
  state.panel = null;
  state.edit = "";
  vi.stubGlobal("window", { history: { replaceState: state.replace } });
  vi.stubEnv("PUBLIC_WEB_URL", "http://localhost:3000");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Publication workflow", () => {
  it.each(["DRAFT", "PAUSED", "RESERVED", "CLOSED"] as const)(
    "saves commercial status %s without enabling publication",
    async (status) => {
      const listing = { ...sale, status };
      const { input, html } = renderPanel({ listing });
      expect(html).toContain("Estado comercial");
      expect(html).toContain("Publicación web");
      state.update.mockResolvedValue({
        ok: true,
        listing,
        publishability: publishability(),
      });
      state.submit!({
        preventDefault: vi.fn(),
      } as unknown as FormEvent<HTMLFormElement>);
      await Promise.all(state.tasks);
      expect(state.update).toHaveBeenCalledTimes(1);
      expect(state.update).toHaveBeenCalledWith(
        detailProperty.id,
        listing.id,
        expect.not.objectContaining({ publicationEnabled: true }),
        detailProperty.slug,
      );
      expect(input.onListingSaved).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    [{ ...facts, propertyIsActive: false }, prices, "property-active"],
    [{ ...facts, imageCount: 0 }, prices, "has-image"],
    [{ ...facts, hasCoverImage: false }, prices, "cover-image"],
    [facts, [], "primary-price"],
  ] as const)(
    "does not block commercial editing when publishing requirements are missing",
    async (activationFacts, operationPrices, missing) => {
      expect(
        listingActivationChecklist(activationFacts, [...operationPrices])
          .missing,
      ).toContain(missing);
      const { html } = renderPanel({
        activationFacts,
        prices: [...operationPrices],
      });
      expect(html).toContain("Publicación web");
      expect(html).toContain("Estado comercial");
      state.update.mockResolvedValue({ ok: true, listing: sale, publishability: publishability() });
      state.submit!({
        preventDefault: vi.fn(),
      } as unknown as FormEvent<HTMLFormElement>);
      await Promise.all(state.tasks);
      expect(state.update).toHaveBeenCalledWith(detailProperty.id, sale.id,
        expect.not.objectContaining({ publicationEnabled: true }), detailProperty.slug);
    },
  );

  it("does not treat CLOSED visibility without price as activation readiness", () => {
    const visible = evaluateListingPublishability({
      ...facts,
      listingStatus: "CLOSED",
      hasPrimaryPrice: false,
    });
    expect(visible.isPublishable).toBe(true);
    expect(listingActivationChecklist(facts, []).missing).toEqual([
      "primary-price",
    ]);
  });

  it("keeps the panel open when definitive API validation fails", async () => {
    const { input } = renderPanel();
    state.update.mockResolvedValue({
      ok: false,
      code: "PUBLICATION_CHECKLIST_INCOMPLETE",
      missing: ["cover-image"],
      error: "Falta portada",
    });
    state.submit!({
      preventDefault: vi.fn(),
    } as unknown as FormEvent<HTMLFormElement>);
    await Promise.all(state.tasks);
    expect(input.onListingSaved).not.toHaveBeenCalled();
  });

  it("saves an available operation without applying publication requirements", async () => {
    renderPanel({
      listing: { ...sale, status: "ACTIVE" },
      prices: [],
      activationFacts: { ...facts, propertyIsActive: false },
    });
    state.update.mockResolvedValue({
      ok: true,
      listing: { ...sale, status: "ACTIVE" },
      publishability: publishability({ ...sale, status: "PAUSED" }),
    });
    state.submit!({
      preventDefault: vi.fn(),
    } as unknown as FormEvent<HTMLFormElement>);
    await Promise.all(state.tasks);
    expect(state.update).toHaveBeenCalledWith(
      detailProperty.id,
      sale.id,
      expect.not.objectContaining({ publicationEnabled: true }),
      detailProperty.slug,
    );
  });

  function renderView(canEdit = true, operations: typeof detailListings = [sale, rent, { ...sale, id: "active", status: "ACTIVE" as const }]) {
    return renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PropertyCommercializationView, {
          propertyId: detailProperty.id,
          propertySlug: detailProperty.slug,
          canEdit,
          activationFacts: facts,
          listings: operations,
          pricesByListingId: { [sale.id]: prices },
          publishabilityByListingId: {},
        }),
      ),
    );
  }
  it("shows an empty state with a sidepanel action when a property has no listings", () => {
    const html = renderView(true, []);
    expect(html).toContain("Sin comercializaciones");
    expect(html).not.toContain("Seleccionar operación");
    expect(html).toContain("Agregar comercialización");
    expect(renderView(false, [])).not.toContain("Agregar comercialización");
  });
  it("shows requirements within the commercial card when a listing is incomplete", () => {
    const html = renderToStaticMarkup(createElement(PropertyListingRequirements, {
      propertyId: detailProperty.id,
      listing: { ...publishability(sale), missing: ["cover-image"], items: [{ key: "cover-image", label: "Imagen de portada", passed: false, message: "Falta portada", href: `/propiedades/${detailProperty.id}/imagenes` }] },
    }));
    expect(html).toContain("Ver requisitos");
    expect(html).toContain("Imagen de portada");
  });
  it("uses the shared commercial fields and disabled controls for immutable type and currency in edit", () => {
    const { html } = renderPanel();
    for (const label of ["Tipo de operación", "Estado", "Expensas", "Moneda de expensas", "Publicación destacada", "Precios", "Etiqueta del precio"]) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(/disabled=""[^>]*aria-haspopup="listbox"[^>]*[\s\S]*?<span class="truncate text-zinc-900">Venta<\/span>/);
    expect(html).toContain('name="persisted-primary-price"');
    expect(html).toContain('value="100.000"');
  });
  it("shows direct edit, no unsupported delete, and only extra allowed actions in the menu", () => {
    state.menus = [];
    const html = renderView();
    expect(html).toContain("Editar comercialización de Venta");
    expect(html).not.toContain("Quitar borrador de Venta");
    expect(state.menus[0]?.items.map(item => item.label)).toEqual(["Publicar", "Cerrar operación"]);
    expect(state.menus.some(menu => menu.items[0]?.label === "Retirar publicación")).toBe(true);
    expect(state.menus.some(menu => menu.items[0]?.label === "Publicar" && menu.items[0]?.disabled)).toBe(true);
    expect(state.menus.some(menu => menu.items[0]?.label === "Publicar" && !menu.items[0]?.disabled)).toBe(true);
    expect(state.menus.every(menu => menu.items.every(item => !/Editar|Eliminar|Quitar/.test(item.label)))).toBe(true);
    state.menus = [];
    const readOnly = renderView(false);
    expect(readOnly).not.toContain("Editar comercialización de Venta");
    expect(readOnly).not.toContain("Más opciones de Venta");
    expect(state.menus).toHaveLength(0);
    state.menus = [];
    renderView(true, [{ ...sale, status: "CLOSED", publicationEnabled: true }]);
    expect(state.menus[0]?.items.map(item => item.label)).toEqual(["Retirar publicación"]);
  });

  it("refreshes the shared RSC header exactly once after saving, without a second router navigation", () => {
    state.edit = sale.id;
    renderView();
    state.panel!.onListingSaved(
      { ...sale, status: "ACTIVE" },
      publishability(),
    );
    expect(state.refresh).toHaveBeenCalledTimes(1);
    expect(state.replace).toHaveBeenCalledWith(
      null,
      "",
      "/propiedades/p/publicaciones",
    );
  });

  it("keeps row, summary, header and public link coherent without changing RENT", () => {
    const activeSale = { ...sale, status: "ACTIVE" as const, publicationEnabled: true };
    const visibility = publishability(activeSale);
    const next = applyListingMutation([sale, rent], {}, activeSale, visibility);
    expect(next.listings[1]).toBe(rent);
    const summary = buildPropertyPublishabilitySummary(
      detailProperty,
      next.listings,
      next.publishabilityByListingId,
    );
    const header = buildPropertyExecutiveSnapshot({
      property: detailProperty,
      publishability: summary,
      listings: next.listings,
      pricesByListingId: { [sale.id]: prices },
      imageCount: 1,
      hasCoverImage: true,
      featureCount: 0,
    });
    expect(summary.isAnyPublishable).toBe(true);
    expect(header.commercialLabel).toBe("Publicada");
    expect(visibility.publicWebUrl).toContain("listingType=SALE");
    const pausedSale = { ...sale, status: "PAUSED" as const };
    const paused = applyListingMutation(
      next.listings,
      next.publishabilityByListingId,
      pausedSale,
      publishability(pausedSale),
    );
    expect(
      buildPropertyPublishabilitySummary(
        detailProperty,
        paused.listings,
        paused.publishabilityByListingId,
      ).isAnyPublishable,
    ).toBe(false);
  });
});
