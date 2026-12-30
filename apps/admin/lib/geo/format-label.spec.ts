import { describe, expect, it } from "vitest";
import { formatGeoLabel } from "./format-label";

describe("geo catalog display labels", () => {
  it("renders uppercase source names without changing original data", () => {
    const source = "LANUS ESTE";
    expect(formatGeoLabel(source)).toBe("Lanús Este");
    expect(source).toBe("LANUS ESTE");
    expect(formatGeoLabel("GERLI")).toBe("Gerli");
    expect(formatGeoLabel("MONTE CHINGOLO")).toBe("Monte Chingolo");
    expect(formatGeoLabel("VALENTIN ALSINA")).toBe("Valentín Alsina");
  });

  it("keeps accredited acronyms, numbers and mixed-case source labels", () => {
    expect(formatGeoLabel("VILLA DE LA UBA II")).toBe("Villa de la UBA II");
    expect(formatGeoLabel("COMUNA 14")).toBe("Comuna 14");
    expect(formatGeoLabel("SAN NICOLAS")).toBe("San Nicolás");
    expect(formatGeoLabel("Palermo Soho")).toBe("Palermo Soho");
  });
});
