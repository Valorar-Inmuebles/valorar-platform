import { createHash } from 'node:crypto';

export interface RetirementPayload {
  protocolVersion: 1;
  taskId: string;
  tenantId: string;
  operationId: string;
  propertyId: string;
  siteId: string;
  deploymentId: string;
  revision: number;
  retiredSlugs: string[];
}
export const webDigest = (value: unknown): string => {
  const canonical = (input: unknown): unknown =>
    Array.isArray(input)
      ? input.map(canonical)
      : input && typeof input === 'object'
        ? Object.fromEntries(
            Object.entries(input)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, entry]) => [key, canonical(entry)]),
          )
        : input;
  return createHash('sha256')
    .update(JSON.stringify(canonical(value)))
    .digest('hex');
};
export type WebErrorCode =
  | 'CONFIGURATION'
  | 'AUTHORITY'
  | 'DESTINATION'
  | 'ACK_INVALID'
  | 'VERIFICATION'
  | 'LEASE_LOST';
export class WebRetirementError extends Error {
  constructor(readonly code: WebErrorCode) {
    super(code);
  }
}
export function safeOrigin(origin: string): string {
  const url = new URL(origin);
  const local =
    process.env.NODE_ENV !== 'production' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.origin !== origin ||
    url.username ||
    url.password
  )
    throw new WebRetirementError('CONFIGURATION');
  return origin;
}
export const publicProbePaths = [
  '/',
  '/propiedades',
  '/propiedades?listingType=SALE',
  '/propiedades?listingType=RENT&page=2',
  '/propiedades?propertyType=HOUSE&bedrooms=2',
  '/sitemap.xml',
];
