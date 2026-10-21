import { ConflictException } from '@nestjs/common';

// Prisma 7 driver errors can be wrapped in meta.driverAdapterError.cause.
// Match fixed backend codes only; never return database messages to the caller.
export function propertyIdentityConflict(error: unknown): string | null {
  const seen = new Set<object>();
  const scan = (value: unknown, depth: number): string | null => {
    if (depth > 8 || value == null) return null;
    if (typeof value === 'string')
      return (
        value.match(
          /PROPERTY_IDENTITY_(?:RESERVED_(?:SLUG|PROPERTY_ID|SOURCE)|INTERNAL_CODE_PENDING|CLAIM_REQUIRED)/,
        )?.[0] ?? null
      );
    if (typeof value !== 'object' || seen.has(value)) return null;
    seen.add(value);
    for (const key of Object.getOwnPropertyNames(value)) {
      const match = scan((value as Record<string, unknown>)[key], depth + 1);
      if (match) return match;
    }
    return null;
  };
  return scan(error, 0);
}

export function throwPropertyIdentityConflict(error: unknown): never {
  const code = propertyIdentityConflict(error);
  if (code)
    throw new ConflictException({
      code,
      message: 'La identidad de la propiedad está reservada.',
    });
  throw error;
}
