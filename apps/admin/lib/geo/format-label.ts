/** Presentation only: never use these labels as catalog identities or write payloads. */
const accreditedSpellings: Record<string, string> = {
  "LANUS ESTE": "Lanús Este",
  "LANUS OESTE": "Lanús Oeste",
  "VALENTIN ALSINA": "Valentín Alsina",
  "CONSTITUCION": "Constitución",
  "SAN NICOLAS": "San Nicolás",
  "VELEZ SARSFIELD": "Vélez Sarsfield",
  "AGRONOMIA": "Agronomía",
  "VILLA PUEYRREDON": "Villa Pueyrredón",
  "VILLA ORTUZAR": "Villa Ortúzar",
  "SAN CRISTOBAL": "San Cristóbal",
};

const connectors = new Set(["de", "del", "la", "las", "los", "y", "e", "en", "el"]);
const acronyms = new Set(["CABA", "UBA", "YPF", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"]);

export function formatGeoLabel(name: string): string {
  const original = name.trim();
  if (!original || original !== original.toLocaleUpperCase("es-AR")) return name;
  if (accreditedSpellings[original]) return accreditedSpellings[original];
  return original.split(/(\s+|-)/).map((part, index) => {
    if (/^(\s+|-)$/.test(part) || /\d/.test(part) || acronyms.has(part)) return part;
    const lower = part.toLocaleLowerCase("es-AR");
    if (index > 0 && connectors.has(lower)) return lower;
    return lower.charAt(0).toLocaleUpperCase("es-AR") + lower.slice(1);
  }).join("");
}
