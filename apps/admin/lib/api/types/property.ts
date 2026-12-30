import type {
  Orientation,
  PropertyBrightness,
  PropertyCondition,
  PropertyLayout,
  PropertyListingType,
  PropertyType,
} from "@repo/shared-types";

export type {
  Orientation,
  PropertyBrightness,
  PropertyCondition,
  PropertyLayout,
};

export type AdminProperty = {
  id: string;
  tenantId: string;
  createdById: string;
  createdBy?: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  } | null;
  assignedToId: string | null;
  slug: string;
  internalCode: string | null;
  title: string;
  description: string | null;
  propertyType: PropertyType;
  subtypeId?: string | null;
  condition: PropertyCondition | null;
  isActive: boolean;
  street: string | null;
  streetNumber: string | null;
  floor: string | null;
  apartment: string | null;
  neighborhood: string | null;
  city: string;
  province: string | null;
  state: string | null;
  country: string;
  countryId: string | null;
  provinceId: string | null;
  localityId: string | null;
  neighborhoodId: string | null;
  subNeighborhoodId?: string | null;
  provinceName: string | null;
  localityName: string | null;
  neighborhoodName: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  totalArea: number | null;
  totalAreaUnit?: "M2" | "HA" | null;
  totalAreaHa?: string | null;
  coveredArea: number | null;
  semiCoveredArea?: number | null;
  uncoveredArea: number | null;
  lotFront: number | null;
  lotDepth: number | null;
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  halfBathrooms: number | null;
  parkingSpaces: number | null;
  propertyPlantCount?: number | null;
  yearBuilt: number | null;
  orientation: Orientation | null;
  layout: PropertyLayout | null;
  brightness: PropertyBrightness | null;
  listingTypes: PropertyListingType[];
  createdAt: string;
  updatedAt: string;
};

export type CreatePropertyPayload = {
  slug?: string;
  title: string;
  propertyType: PropertyType;
  subtypeId?: string | null;
  city?: string;
  description?: string;
  internalCode?: string;
  condition?: PropertyCondition;
  street?: string;
  streetNumber?: string;
  floor?: string;
  apartment?: string;
  neighborhood?: string;
  province?: string;
  countryId?: string;
  provinceId?: string;
  departmentId?: string;
  localityId?: string;
  neighborhoodId?: string | null;
  subNeighborhoodId?: string | null;
  country?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
  rooms?: number;
  bedrooms?: number;
  bathrooms?: number;
  halfBathrooms?: number;
  parkingSpaces?: number;
  totalArea?: number;
  totalAreaHa?: string;
  totalAreaUnit?: "M2" | "HA";
  coveredArea?: number;
  semiCoveredArea?: number;
  uncoveredArea?: number;
  lotFront?: number;
  lotDepth?: number;
  propertyPlantCount?: number;
  yearBuilt?: number;
  orientation?: Orientation;
  layout?: PropertyLayout;
  brightness?: PropertyBrightness;
  assignedToId?: string | null;
};

export type UpdatePropertyPayload = {
  [K in keyof CreatePropertyPayload]?: K extends
    "slug" | "title" | "propertyType" | "city" | "country"
    ? CreatePropertyPayload[K]
    : CreatePropertyPayload[K] | null;
} & {
  /** Exclusivo de la acción explícita Restaurar; no forma parte del formulario. */
  isActive?: boolean;
};

export type PropertyFormValues = {
  title: string;
  slug: string;
  propertyType: PropertyType | "";
  subtypeId: string;
  city: string;
  description: string;
  internalCode: string;
  condition: PropertyCondition | "";
  street: string;
  streetNumber: string;
  floor: string;
  apartment: string;
  neighborhood: string;
  province: string;
  countryId: string;
  provinceId: string;
  departmentId: string;
  departmentName: string;
  localityId: string;
  neighborhoodId: string;
  subNeighborhoodId: string;
  provinceName: string;
  localityName: string;
  neighborhoodName: string;
  postalCode: string;
  latitude: string;
  longitude: string;
  rooms: string;
  bedrooms: string;
  bathrooms: string;
  halfBathrooms: string;
  parkingSpaces: string;
  totalArea: string;
  totalAreaHa: string;
  totalAreaUnit: "M2" | "HA" | "";
  coveredArea: string;
  semiCoveredArea: string;
  uncoveredArea: string;
  lotFront: string;
  lotDepth: string;
  propertyPlantCount: string;
  yearBuilt: string;
  orientation: Orientation | "";
  layout: PropertyLayout | "";
  brightness: PropertyBrightness | "";
  assignedToId: string;
};
