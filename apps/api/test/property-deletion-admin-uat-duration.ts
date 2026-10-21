/** Local, non-deployable UAT only. Never read this variable in production code. */
export function localUatDurationMs(value: string | undefined): number {
  if (value === undefined) return 60 * 60 * 1000;
  if (!/^(?:[1-9]|[1-5][0-9]|60)$/.test(value)) {
    throw new Error('E4_UAT_MINUTES debe ser un entero entre 1 y 60.');
  }
  return Number(value) * 60 * 1000;
}
