import { describe, expect, it } from "vitest";
import { selectCabaNeighborhood, selectLocationLevel } from "./location-selection";

const selected = {
  countryId: "ar",
  provinceId: "ba",
  provinceName: "Buenos Aires",
  departmentId: "lanus",
  departmentName: "Lanús",
  localityId: "este",
  localityName: "Lanús Este",
  neighborhoodId: "barrio",
  neighborhoodName: "Barrio",
};

describe("hierarchical selection", () => {
  it("derives the exact commune for each CABA neighborhood and clears a previous zone", () => {
    const caba = { ...selected, provinceId: "caba", provinceName: "Capital Federal" };
    const palermo = selectCabaNeighborhood(caba, {
      id: "palermo", name: "PALERMO", provinceId: "caba", departmentId: "comuna-14",
    });
    expect(palermo).toMatchObject({
      departmentId: "comuna-14", localityId: "palermo", neighborhoodId: "",
    });
    const belgrano = selectCabaNeighborhood({ ...palermo, neighborhoodId: "soho" }, {
      id: "belgrano", name: "BELGRANO", provinceId: "caba", departmentId: "comuna-13",
    });
    expect(belgrano).toMatchObject({
      departmentId: "comuna-13", localityId: "belgrano", neighborhoodId: "",
    });
    expect(selectCabaNeighborhood(belgrano, null)).toMatchObject({
      departmentId: "", localityId: "", neighborhoodId: "",
    });
    expect(() => selectCabaNeighborhood(caba, {
      id: "wrong", name: "Wrong", provinceId: "other", departmentId: "other",
    })).toThrow("no pertenece");
  });
  it("clears every descendant after changing country, province or department", () => {
    expect(selectLocationLevel(selected, "country", "other")).toMatchObject({
      countryId: "other",
      provinceId: "",
      departmentId: "",
      localityId: "",
      neighborhoodId: "",
    });
    expect(
      selectLocationLevel(selected, "province", "caba", "CABA"),
    ).toMatchObject({
      provinceId: "caba",
      departmentId: "",
      localityId: "",
      neighborhoodId: "",
    });
    expect(
      selectLocationLevel(selected, "department", "comuna-14", "Comuna 14"),
    ).toMatchObject({
      departmentId: "comuna-14",
      localityId: "",
      neighborhoodId: "",
    });
    expect(
      selectLocationLevel(selected, "locality", "palermo", "Palermo"),
    ).toMatchObject({
      localityId: "palermo",
      neighborhoodId: "",
    });
  });
});
