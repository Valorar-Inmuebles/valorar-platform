/** Decimal text only: 1 ha = 10,000 m² and 0.000001 ha = 0.01 m². */
export function hectaresToSquareMetres(value: string): string | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d{1,8}(?:\.\d{0,6})?$/.test(normalized)) return null;
  const [whole, fractional = ""] = normalized.split(".");
  const cents = BigInt(whole ?? "0") * 1000000n + BigInt(fractional.padEnd(6, "0") || "0");
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

export function squareMetresToHectares(value: string): string {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return "";
  const [whole, fractional = ""] = value.split(".");
  const cents = BigInt(whole ?? "0") * 100n + BigInt(fractional.padEnd(2, "0"));
  return `${cents / 1000000n}.${String(cents % 1000000n).padStart(6, "0")}`.replace(/\.?0+$/, "");
}
