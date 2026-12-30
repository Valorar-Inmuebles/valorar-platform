/** Internal CRM codes only; never apply this policy to slugs or external references. */
export const INTERNAL_CODE_PATTERN = /^[A-Z0-9._-]+$/;

export function normalizeInternalCode(value: string): string {
  return value.toUpperCase();
}

export function internalCodeError(value: string): string | null {
  return value && !INTERNAL_CODE_PATTERN.test(normalizeInternalCode(value))
    ? "El código interno solo admite letras A-Z, números, guion (-), punto (.) y guion bajo (_), sin espacios ni tildes."
    : null;
}
