import { describe, expect, it } from "vitest";
import { floatingPlacement } from "./floating-placement";

const viewport = { width: 1280, height: 800 };
const panel = { contentHeight: 220, maxHeight: 224, panelWidth: 180, panelLeft: 1050 };

describe("Admin floating panel placement", () => {
  it("opens downward with space and keeps trigger alignment", () => {
    expect(floatingPlacement({ trigger: { top: 80, bottom: 112, left: 1050, right: 1130 }, viewport, ...panel }))
      .toEqual({ side: "bottom", top: 118, left: 1050, width: 180, maxHeight: 674 });
  });

  it("flips the property page-size selector upward at the viewport bottom", () => {
    const result = floatingPlacement({ trigger: { top: 748, bottom: 780, left: 1150, right: 1230 }, viewport, contentHeight: 96, maxHeight: 224, panelWidth: 80, panelLeft: 1150 });
    expect(result).toMatchObject({ side: "top", top: 646, left: 1150, width: 80 });
  });

  it("uses the better side and caps height when neither side fits", () => {
    const result = floatingPlacement({ trigger: { top: 250, bottom: 282, left: 30, right: 130 }, viewport: { width: 320, height: 400 }, contentHeight: 600, maxHeight: Infinity, panelWidth: 500, panelLeft: 30 });
    expect(result).toMatchObject({ side: "top", maxHeight: 236, width: 304, left: 8, top: 8 });
  });

  it("keeps an end-aligned menu within a narrow viewport", () => {
    const result = floatingPlacement({ trigger: { top: 25, bottom: 57, left: 265, right: 297 }, viewport: { width: 320, height: 400 }, contentHeight: 56, maxHeight: Infinity, panelWidth: 180, panelLeft: 265 });
    expect(result).toMatchObject({ side: "bottom", left: 132, width: 180 });
  });

  it("re-evaluates the same control after scrolling a container", () => {
    const centered = floatingPlacement({ trigger: { top: 350, bottom: 382, left: 240, right: 320 }, viewport, ...panel, panelLeft: 240 });
    const scrolled = floatingPlacement({ trigger: { top: 750, bottom: 782, left: 240, right: 320 }, viewport, ...panel, panelLeft: 240 });
    expect(centered).toMatchObject({ side: "bottom", top: 388 });
    expect(scrolled).toMatchObject({ side: "top", top: 524 });
  });
});
