import { PropertyType } from '../generated/prisma/client';

// Release-owned, immutable codes. Labels and ordering are initial values only.
export const G2_GROUPS = [
  { code: 'ROOMS', name: 'Ambientes' },
  { code: 'INSTALLATIONS', name: 'Instalaciones' },
  { code: 'SERVICES', name: 'Servicios' },
  { code: 'EQUIPMENT', name: 'Equipamiento' },
  { code: 'AMENITIES', name: 'Amenities' },
  { code: 'SECURITY', name: 'Seguridad' },
  { code: 'ACCESSIBILITY', name: 'Accesibilidad' },
  { code: 'CONSTRUCTION', name: 'Características constructivas' },
  { code: 'GENERAL_CHARACTERISTICS', name: 'Características generales' },
] as const;

export const G2_PROPERTY_TYPES: Array<{ code: PropertyType; label: string }> = [
  { code: PropertyType.HOUSE, label: 'Casa' },
  { code: PropertyType.APARTMENT, label: 'Departamento' },
  { code: PropertyType.PH, label: 'PH' },
  { code: PropertyType.OFFICE, label: 'Oficina' },
  { code: PropertyType.COMMERCIAL, label: 'Local comercial' },
  { code: PropertyType.WAREHOUSE, label: 'Galpón / depósito' },
  { code: PropertyType.INDUSTRIAL, label: 'Industrial' },
  { code: PropertyType.LAND, label: 'Terreno' },
  { code: PropertyType.FIELD, label: 'Campo' },
  { code: PropertyType.GARAGE, label: 'Cochera' },
  { code: PropertyType.COUNTRY_HOUSE, label: 'Casa quinta' },
  { code: PropertyType.OTHER, label: 'Otro' },
];

export const G2_SUBTYPES: Array<{
  code: string;
  name: string;
  types: PropertyType[];
}> = [
  {
    code: 'STANDARD',
    name: 'Estándar',
    types: [PropertyType.APARTMENT, PropertyType.HOUSE],
  },
  { code: 'FLOOR', name: 'Piso', types: [PropertyType.APARTMENT] },
  { code: 'SEMI_FLOOR', name: 'Semipiso', types: [PropertyType.APARTMENT] },
  {
    code: 'DUPLEX',
    name: 'Dúplex',
    types: [PropertyType.APARTMENT, PropertyType.HOUSE],
  },
  {
    code: 'TRIPLEX',
    name: 'Tríplex',
    types: [PropertyType.APARTMENT, PropertyType.HOUSE],
  },
  { code: 'LOFT', name: 'Loft', types: [PropertyType.APARTMENT] },
  { code: 'PENTHOUSE', name: 'Penthouse', types: [PropertyType.APARTMENT] },
  { code: 'CHALET', name: 'Chalet', types: [PropertyType.HOUSE] },
  { code: 'CABIN', name: 'Cabaña', types: [PropertyType.HOUSE] },
];

export const G2_OPTION_SETS = [
  {
    code: 'GARAGE_ALLOCATION',
    name: 'Asignación de cochera',
    group: 'GENERAL_CHARACTERISTICS',
  },
  {
    code: 'GARAGE_COVERAGE',
    name: 'Cobertura de cochera',
    group: 'GENERAL_CHARACTERISTICS',
  },
  {
    code: 'GARAGE_LOCATION',
    name: 'Ubicación de cochera',
    group: 'GENERAL_CHARACTERISTICS',
  },
] as const;

// All 44 historical feature identities remain unchanged. C means unresolved
// applicability: group metadata is available but no strict rule is initialized.
export const G2_FEATURES: Record<
  string,
  { group: string; optionSet?: string }
> = {
  'apto-credito': { group: 'GENERAL_CHARACTERISTICS' },
  'apto-profesional': { group: 'GENERAL_CHARACTERISTICS' },
  'uso-comercial': { group: 'GENERAL_CHARACTERISTICS' },
  'acepta-permuta': { group: 'GENERAL_CHARACTERISTICS' },
  'cochera-fija': {
    group: 'GENERAL_CHARACTERISTICS',
    optionSet: 'GARAGE_ALLOCATION',
  },
  'cochera-movil': {
    group: 'GENERAL_CHARACTERISTICS',
    optionSet: 'GARAGE_ALLOCATION',
  },
  'cochera-superior': { group: 'GENERAL_CHARACTERISTICS' },
  'cochera-cubierta': {
    group: 'GENERAL_CHARACTERISTICS',
    optionSet: 'GARAGE_COVERAGE',
  },
  'cochera-semicubierta': {
    group: 'GENERAL_CHARACTERISTICS',
    optionSet: 'GARAGE_COVERAGE',
  },
  'cochera-descubierta': {
    group: 'GENERAL_CHARACTERISTICS',
    optionSet: 'GARAGE_COVERAGE',
  },
  'cochera-planta-baja': {
    group: 'GENERAL_CHARACTERISTICS',
    optionSet: 'GARAGE_LOCATION',
  },
  'cochera-subsuelo': {
    group: 'GENERAL_CHARACTERISTICS',
    optionSet: 'GARAGE_LOCATION',
  },
  'agua-corriente': { group: 'SERVICES' },
  'gas-natural': { group: 'SERVICES' },
  'gas-envasado': { group: 'SERVICES' },
  cloacas: { group: 'SERVICES' },
  internet: { group: 'SERVICES' },
  electricidad: { group: 'SERVICES' },
  banos: { group: 'ROOMS' },
  'bano-en-suite': { group: 'ROOMS' },
  toilette: { group: 'ROOMS' },
  living: { group: 'ROOMS' },
  comedor: { group: 'ROOMS' },
  cocina: { group: 'ROOMS' },
  escritorio: { group: 'ROOMS' },
  dependencia: { group: 'ROOMS' },
  lavadero: { group: 'ROOMS' },
  jardin: { group: 'ROOMS' },
  patio: { group: 'ROOMS' },
  balcon: { group: 'ROOMS' },
  terraza: { group: 'ROOMS' },
  baulera: { group: 'ROOMS' },
  pileta: { group: 'AMENITIES' },
  parrilla: { group: 'AMENITIES' },
  quincho: { group: 'AMENITIES' },
  'seguridad-24h': { group: 'SECURITY' },
  portero: { group: 'SECURITY' },
  'aire-acondicionado': { group: 'EQUIPMENT' },
  calefaccion: { group: 'INSTALLATIONS' },
  ascensor: { group: 'INSTALLATIONS' },
  gimnasio: { group: 'AMENITIES' },
  sum: { group: 'AMENITIES' },
  amoblado: { group: 'EQUIPMENT' },
  'acepta-mascotas': { group: 'GENERAL_CHARACTERISTICS' },
};

export const G2_SYNONYMS: Record<string, string[]> = {
  electricidad: ['luz electrica'],
  pileta: ['piscina'],
  sum: ['salon de usos multiples'],
  'acepta-mascotas': ['permite mascotas'],
};

const P = PropertyType;
export const G2_PENDING_SLUGS = [
  'apto-credito',
  'uso-comercial',
  'acepta-permuta',
  'cochera-superior',
  'banos',
  'toilette',
  'portero',
  'acepta-mascotas',
];

export const G2_RESTRICTED_TYPES: Record<string, PropertyType[]> = {
  'apto-profesional': [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.OFFICE,
    P.COMMERCIAL,
    P.COUNTRY_HOUSE,
    P.OTHER,
  ],
  'cochera-fija': [P.GARAGE],
  'cochera-movil': [P.GARAGE],
  'cochera-cubierta': [P.GARAGE],
  'cochera-semicubierta': [P.GARAGE],
  'cochera-descubierta': [P.GARAGE],
  'cochera-planta-baja': [P.GARAGE],
  'cochera-subsuelo': [P.GARAGE],
  'bano-en-suite': [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.OTHER],
  living: [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.OTHER],
  comedor: [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.OTHER],
  cocina: [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.OFFICE,
    P.COMMERCIAL,
    P.COUNTRY_HOUSE,
    P.OTHER,
  ],
  escritorio: [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.OFFICE,
    P.COMMERCIAL,
    P.COUNTRY_HOUSE,
    P.OTHER,
  ],
  dependencia: [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.OTHER],
  lavadero: [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.OTHER],
  jardin: [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.FIELD, P.OTHER],
  patio: [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.COMMERCIAL, P.OTHER],
  balcon: [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.COUNTRY_HOUSE,
    P.OFFICE,
    P.COMMERCIAL,
    P.OTHER,
  ],
  terraza: [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.COUNTRY_HOUSE,
    P.OFFICE,
    P.COMMERCIAL,
    P.OTHER,
  ],
  baulera: [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.COUNTRY_HOUSE,
    P.OFFICE,
    P.COMMERCIAL,
    P.GARAGE,
    P.OTHER,
  ],
  pileta: [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.FIELD, P.OTHER],
  parrilla: [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.FIELD, P.OTHER],
  quincho: [P.HOUSE, P.APARTMENT, P.PH, P.COUNTRY_HOUSE, P.FIELD, P.OTHER],
  ascensor: [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.OFFICE,
    P.COMMERCIAL,
    P.WAREHOUSE,
    P.INDUSTRIAL,
    P.COUNTRY_HOUSE,
    P.OTHER,
  ],
  gimnasio: [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.OFFICE,
    P.COMMERCIAL,
    P.COUNTRY_HOUSE,
    P.OTHER,
  ],
  sum: [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.OFFICE,
    P.COMMERCIAL,
    P.COUNTRY_HOUSE,
    P.OTHER,
  ],
  amoblado: [
    P.HOUSE,
    P.APARTMENT,
    P.PH,
    P.OFFICE,
    P.COMMERCIAL,
    P.COUNTRY_HOUSE,
    P.OTHER,
  ],
};

export const G2_DEVELOPMENT_SLUGS = [
  'apto-profesional',
  'uso-comercial',
  'agua-corriente',
  'gas-natural',
  'gas-envasado',
  'cloacas',
  'internet',
  'electricidad',
  'pileta',
  'parrilla',
  'quincho',
  'seguridad-24h',
  'portero',
  'aire-acondicionado',
  'calefaccion',
  'ascensor',
  'gimnasio',
  'sum',
];

// Existing whitelist, unchanged. A future API gate decides whether to expand it.
export const G2_TYPOLOGY_SLUGS = [
  'banos',
  'bano-en-suite',
  'toilette',
  'cocina',
  'living',
  'comedor',
  'escritorio',
  'dependencia',
  'lavadero',
  'balcon',
  'terraza',
  'patio',
  'baulera',
];
