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
    const configs = recommend({ clearHeightInches: 114, handedness: "both", widthInches: 170, purpose: "improvement", playingAbility: 74, ballAccuracy: 5, clubAccuracy: 5, development: "strong", outcome: "handicap" }, gregCatalog);
    expect(configs[0].feasibility).toBe("needs_review");
    expect(launchMonitorPriority({ playingAbility: 74, purpose: "improvement", ballAccuracy: 5, clubAccuracy: 5, development: "strong", outcome: "handicap" }).score).toBe(100);
  });
});
