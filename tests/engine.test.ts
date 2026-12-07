import { describe, expect, it } from "vitest";
import { gregCatalog } from "../lib/catalog";
import { launchMonitorPriority, recommend } from "../lib/engine";
describe("recommendation engine", () => {
  it("excludes standard overhead configurations below 108 inches", () => {
    const configs = recommend({ clearHeightInches: 107, widthInches: 180, depthInches: 210 }, gregCatalog);
    expect(configs[0].feasibility).toBe("excluded");
    expect(configs[0].rules.some(x => x.id === "LM_HEIGHT_001" && x.outcome === "exclude")).toBe(true);
  });
  it("keeps unmeasured spaces in review and scores the provisional priority profile", () => {
    const configs = recommend({ clearHeightInches: 114, handedness: "both", widthInches: 170, purpose: "improvement", handicap: 4, ballAccuracy: 5, clubAccuracy: 5, development: "strong", outcome: "handicap" }, gregCatalog);
    expect(configs[0].feasibility).toBe("needs_review");
    expect(launchMonitorPriority({ handicap: 4, purpose: "improvement", ballAccuracy: 5, clubAccuracy: 5, development: "strong", outcome: "handicap" }).score).toBe(100);
  });
  it("keeps the two new left-handed requests distinct and flags a narrow room", () => {
    const occasional = recommend({ clearHeightInches: 114, widthInches: 170, depthInches: 210, handedness: "left_occasional" }, gregCatalog)[0];
    const future = recommend({ clearHeightInches: 114, widthInches: 170, depthInches: 210, handedness: "left_flexible" }, gregCatalog)[0];
    expect(occasional.rules.some(x => x.id === "OCCASIONAL_LEFT")).toBe(true);
    expect(future.rules.some(x => x.id === "FUTURE_LEFT")).toBe(true);
    expect(occasional.rules.some(x => x.id === "HANDEDNESS_WIDTH")).toBe(true);
  });
  it("reviews display scope, invalid turf dimensions, and separate light conditions", () => {
    const config = recommend({ clearHeightInches: 114, widthInches: 150, depthInches: 180, additionalDisplays: "yes", additionalDisplayCount: 2, turfWidthInches: 160, turfDepthInches: 190, sunlight: "yes", sunlightBlockable: "no", indoorLight: "bright" }, gregCatalog)[0];
    expect(config.rules.map(x => x.id)).toEqual(expect.arrayContaining(["ADDITIONAL_DISPLAYS", "TURF_DIMENSIONS", "SUNLIGHT_CONTROL", "BRIGHT_INDOOR_LIGHT"]));
  });
});
