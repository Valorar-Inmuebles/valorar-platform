import { describe, expect, it } from "vitest";
import {
  emptyDevelopmentFormValues,
  developmentToFormValues,
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  validateDevelopmentFormValues,
  validateDevelopmentGeoFields,
} from "./form";
import type { AdminDevelopment } from "@/lib/api/types/development";

describe("Development V1/V2 geo form", () => {
  it("sends the selected CABA commercial-zone ID in create and edit payloads", () => {
    const value = {
      ...emptyDevelopmentFormValues(),
      title: "Edificio Palermo",
      slug: "edificio-palermo",
      shortDescription: "Emprendimiento",
      description: "Detalle",
      countryId: "ar",
      provinceId: "caba",
      provinceName: "Capital Federal",
      departmentId: "comuna-14",
      localityId: "palermo",
      localityName: "PALERMO",
      neighborhoodId: "soho",
      subNeighborhoodId: "sector",
      neighborhoodName: "Palermo Soho",
    };
    expect(validateDevelopmentFormValues(value)).toBeNull();
    expect(formValuesToCreatePayload(value)).toMatchObject({
      departmentId: "comuna-14",
      localityId: "palermo",
      neighborhoodId: "soho",
      subNeighborhoodId: "sector",
    });
    expect(formValuesToUpdatePayload(value, { ...value, neighborhoodId: "" })).toMatchObject({
      neighborhoodId: "soho",
    });
  });
  it("restores the selected zone from a Development response", () => {
    const values = developmentToFormValues({
      title: "Edificio Palermo",
      slug: "edificio-palermo",
      shortDescription: "Emprendimiento",
      description: "Detalle",
      city: "PALERMO",
      localityId: "palermo",
      localityName: "PALERMO",
      neighborhoodId: "soho",
      neighborhoodName: "Palermo Soho",
      isActive: true,
    } as AdminDevelopment);
    expect(values).toMatchObject({
      localityId: "palermo",
      neighborhoodId: "soho",
      neighborhoodName: "Palermo Soho",
    });
  });
  it("omits unchanged V2 IDs on an unrelated edit, preserving inactive historical references", () => {
    const original = { ...emptyDevelopmentFormValues(), countryId: "ar", provinceId: "ba", localityId: "lanus-este", neighborhoodId: "zona", subNeighborhoodId: "sector", departmentId: "" };
    const patch = formValuesToUpdatePayload({ ...original, departmentId: "lanus", title: "Nuevo título" }, original);
    for (const key of ["countryId", "provinceId", "departmentId", "localityId", "neighborhoodId", "subNeighborhoodId"])
      expect(patch).not.toHaveProperty(key);
  });
  it("edits a legacy description without migrating its location or snapshots", () => {
    const original = {
      ...emptyDevelopmentFormValues(),
      title: "Edificio",
      slug: "edificio",
      shortDescription: "Antes",
      description: "Detalle",
      provinceId: "old-province",
      localityId: "old-locality",
      localityName: "Ciudad histórica",
      city: "Ciudad histórica",
    };
    const current = { ...original, shortDescription: "Después" };
    expect(validateDevelopmentFormValues(current, true)).toBeNull();
    const patch = formValuesToUpdatePayload(current, original);
    expect(patch.shortDescription).toBe("Después");
    for (const key of [
      "countryId",
      "provinceId",
      "departmentId",
      "localityId",
      "neighborhoodId",
      "subNeighborhoodId",
      "city",
      "province",
      "neighborhood",
    ])
      expect(patch).not.toHaveProperty(key);
  });
  it("requires a department when voluntarily replacing the historical location", () => {
    const value = {
      ...emptyDevelopmentFormValues(),
      title: "Edificio",
      slug: "edificio",
      shortDescription: "Breve",
      description: "Detalle",
      countryId: "ar",
      provinceId: "ba",
    };
    expect(validateDevelopmentFormValues(value)).toContain(
      "partido, departamento o comuna",
    );
  });
  it("keeps the complete GEO V2 hierarchy when a CABA barrio changes, even when province and country stay the same", () => {
    const original = { ...emptyDevelopmentFormValues(), countryId: "ar", provinceId: "caba", provinceName: "Capital Federal",
      localityId: "palermo", localityName: "Palermo", departmentId: "", neighborhoodId: "" };
    const current = { ...original, localityId: "flores", localityName: "Flores", departmentId: "comuna-7",
      latitude: "-34.63", longitude: "-58.46" };
    expect(formValuesToUpdatePayload(current, original)).toMatchObject({
      countryId: "ar", provinceId: "caba", departmentId: "comuna-7", localityId: "flores",
      latitude: -34.63, longitude: -58.46,
    });
    expect(formValuesToCreatePayload(current)).toMatchObject({ provinceId: "caba", departmentId: "comuna-7", localityId: "flores" });
  });
  it("sends only coordinates for a confirmed map point on V2 or legacy history", () => {
    const v2 = { ...emptyDevelopmentFormValues(), countryId: "ar", provinceId: "caba", departmentId: "", localityId: "flores", localityName: "Flores" };
    const legacy = { ...v2, countryId: "", localityId: "historic-locality" };
    for (const initial of [v2, legacy]) {
      const patch = formValuesToUpdatePayload({ ...initial, latitude: "-34.6300000", longitude: "-58.4600000" }, initial);
      expect(patch).toEqual({ latitude: -34.63, longitude: -58.46 });
    }
  });
  it("validates incomplete V2 selections at the corresponding controls while allowing unchanged legacy history", () => {
    const value = { ...emptyDevelopmentFormValues(), countryId: "ar", provinceId: "caba", localityId: "" };
    expect(validateDevelopmentGeoFields(value)).toMatchObject({ departmentId: expect.any(String), localityId: expect.any(String) });
    expect(validateDevelopmentGeoFields(value, true)).toEqual({});
  });
});
