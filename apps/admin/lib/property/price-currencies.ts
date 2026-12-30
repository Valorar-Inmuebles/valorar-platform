import { CURRENCY_OPTIONS } from "@/lib/format/listing-labels";

export function availablePriceCurrencies(prices: readonly { currency: string }[], exceptIndex = -1) {
  const used = new Set(prices.filter((_, index) => index !== exceptIndex).map(price => price.currency));
  return CURRENCY_OPTIONS.filter(option => !used.has(option.value));
}
