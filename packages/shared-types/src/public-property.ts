import type { PropertyGeoFields } from "./geo";

export type Currency = "ARS" | "USD";

export type PropertyListingType = "SALE" | "RENT" | "TEMPORARY_RENT";

export type PropertyListingStatus =
  | "DRAFT"
  | "ACTIVE"
  | "PAUSED"
  | "SUSPENDED"
  | "RESERVED"
  | "CLOSED";

export function getListingStatusLabel(
  status: PropertyListingStatus,
  listingType: PropertyListingType,
): string {
  if (status === "CLOSED") {
    return listingType === "SALE" ? "Vendida" : "Alquilada";
  }

  return {
    DRAFT: "Borrador",
    ACTIVE: "Activa",
    PAUSED: "Pausada",
    SUSPENDED: "Suspendida",
    RESERVED: "Reservada",
    CLOSED: "Cerrada",
  }[status];
}

export type PropertyFeatureCategory =
  | "GENERAL"
  | "SERVICE"
  | "ROOM"
  | "AMENITY";

export type PropertyType =
  | "HOUSE"
  | "APARTMENT"
  | "PH"
  | "OFFICE"
  | "COMMERCIAL"
  | "WAREHOUSE"
  | "INDUSTRIAL"
  | "LAND"
  | "FIELD"
  | "GARAGE"
  | "COUNTRY_HOUSE"
  | "OTHER";

export type PropertyCondition =
  | "NEW"
  | "EXCELLENT"
  | "VERY_GOOD"
  | "GOOD"
  | "REGULAR"
  | "TO_RENOVATE"
  | "UNDER_CONSTRUCTION";

export type Orientation =
  | "NORTH"
  | "SOUTH"
  | "EAST"
  | "WEST"
  | "NORTHEAST"
  | "NORTHWEST"
  | "SOUTHEAST"
  | "SOUTHWEST";

export type PropertyLayout = "FRONT" | "BACK" | "SIDE" | "INTERNAL" | "CORNER";

export type PropertyBrightness = "LOW" | "MEDIUM" | "HIGH";

export type PublicCoverImage = {
  url: string | null;
  storageKey: string;
  altText: string | null;
};

export type PublicPropertyCard = PropertyGeoFields & {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  propertyType: PropertyType;
  city: string;
  neighborhood: string | null;
  coverImage: PublicCoverImage;
  /** Null when the listing has no primary price (“Consultar precio”). */
  price: number | null;
  currency: Currency | null;
  bedrooms: number | null;
  bathrooms: number | null;
  totalArea: number | null;
  listingType: PropertyListingType;
  listingStatus: PropertyListingStatus;
};

export type PublicPropertyListMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type PublicPropertyListResponse = {
  data: PublicPropertyCard[];
  meta: PublicPropertyListMeta;
};

export type PublicPropertyImage = {
  id: string;
  url: string | null;
  storageKey: string;
  altText: string | null;
  sortOrder: number;
  isCover: boolean;
};

export type PublicPropertyPrimaryPrice = {
  amount: number;
  currency: Currency;
  label: string | null;
};

export type PublicPropertyListing = {
  id: string;
  listingType: PropertyListingType;
  listingStatus: PropertyListingStatus;
  isFeatured: boolean;
  publishedAt: string | null;
  expensesAmount: number | null;
  expensesCurrency: Currency | null;
  /** Null when the listing has no primary price (“Consultar precio”). */
  primaryPrice: PublicPropertyPrimaryPrice | null;
};

export type PublicPropertyFeature = {
  id: string;
  name: string;
  slug: string;
  category: PropertyFeatureCategory;
  value: string | null;
};

export type PublicPropertyDetail = PropertyGeoFields & {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  propertyType: PropertyType;
  city: string;
  neighborhood: string | null;
  province: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  condition: PropertyCondition | null;
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  halfBathrooms: number | null;
  parkingSpaces: number | null;
  totalArea: number | null;
  coveredArea: number | null;
  uncoveredArea: number | null;
  lotFront: number | null;
  lotDepth: number | null;
  yearBuilt: number | null;
  orientation: Orientation | null;
  layout: PropertyLayout | null;
  brightness: PropertyBrightness | null;
  coverImage: PublicCoverImage;
  /** Null when the listing has no primary price (“Consultar precio”). */
  price: PublicPropertyPrimaryPrice | null;
  listingType: PropertyListingType;
  listing: PublicPropertyListing;
  gallery: PublicPropertyImage[];
  features: PublicPropertyFeature[];
  availableListingTypes: PropertyListingType[];
};

export type GeocodeSource = "MANUAL" | "GOOGLE_PLACES" | "IMPORT";

export type GeocodeAccuracy = "EXACT" | "APPROXIMATE" | "NEIGHBORHOOD" | "CITY";
