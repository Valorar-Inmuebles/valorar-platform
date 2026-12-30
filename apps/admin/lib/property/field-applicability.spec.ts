import { describe, expect, it } from "vitest";
import { PROPERTY_TYPE_OPTIONS } from "@/lib/format/property-labels";
import { emptyPropertyFormValues, formValuesToUpdatePayload } from "./form";
import {
  FIELD_GROUPS, PROPERTY_FIELD_APPLICABILITY, additionalFields,
  applicableFields, fieldsAffectedByTypeChange,
} from "./field-applicability";

// G1-SUP-02: quantities include plants; surfaces include semi-covered area.
const approved: Record<keyof typeof PROPERTY_FIELD_APPLICABILITY, string> = {
  APARTMENT: "111111|111100|11111",
  HOUSE: "111111|111111|11011",
  PH: "111111|111100|11111",
  COUNTRY_HOUSE: "111111|111111|11011",
  OFFICE: "101111|111100|11111",
  COMMERCIAL: "101111|111111|11111",
  WAREHOUSE: "001111|111111|10001",
  INDUSTRIAL: "001111|111111|10001",
  LAND: "000000|100011|01000",
  FIELD: "000000|110000|10000",
  GARAGE: "000000|111100|10000",
  OTHER: "111111|111111|11111",
};

describe("G1 property field applicability", () => {
  it("covers exactly the 12 current property types and every approved field", () => {
    expect(Object.keys(approved).sort()).toEqual(PROPERTY_TYPE_OPTIONS.map((item) => item.value).sort());
    for (const [type, bits] of Object.entries(approved) as [keyof typeof approved, string][]) {
      const groups = bits.split("|");
      for (const [index, group] of (["quantities", "surfaces", "physical"] as const).entries()) {
        expect(groups[index]).toHaveLength(FIELD_GROUPS[group].length);
        expect(FIELD_GROUPS[group].map((field) =>
          applicableFields(type, group).includes(field) ? "1" : "0").join(""), `${type} ${group}`).toBe(groups[index]);
      }
    }
  });

  it("hides empty sections; restores filled, zero and explicit clear fields in additional data", () => {
    const baseline = { ...emptyPropertyFormValues(), propertyType: "LAND" as const, rooms: "0", coveredArea: "60", condition: "GOOD" as const };
    const values = { ...baseline, coveredArea: "" };
    expect(applicableFields("LAND", "quantities")).toEqual([]);
    expect(additionalFields(values, baseline, "quantities")).toEqual(["rooms"]);
    expect(additionalFields(values, baseline, "surfaces")).toEqual(["coveredArea"]);
    expect(additionalFields(values, baseline, "physical")).toEqual(["condition"]);
    expect(formValuesToUpdatePayload(baseline, baseline)).toEqual({});
    expect(formValuesToUpdatePayload(values, baseline)).toEqual({ coveredArea: null });
  });

  it("warns only on filled applicable fields lost on a type change, without changing their values or PATCHing them", () => {
    const original = { ...emptyPropertyFormValues(), propertyType: "HOUSE" as const, rooms: "0", bedrooms: "", bathrooms: "2", layout: "FRONT" as const, orientation: "NORTH" as const };
    expect(fieldsAffectedByTypeChange(original, "LAND")).toEqual(["rooms", "bathrooms"]);
    const next = { ...original, propertyType: "LAND" as const };
    expect(formValuesToUpdatePayload(next, original)).toEqual({ propertyType: "LAND" });
    expect(additionalFields(next, original, "quantities")).toEqual(["rooms", "bathrooms"]);
    const restored = { ...next, propertyType: "HOUSE" as const };
    expect(applicableFields(restored.propertyType, "quantities")).toContain("rooms");
    expect(restored.rooms).toBe("0");
    expect(formValuesToUpdatePayload(restored, original)).toEqual({});
  });
});
