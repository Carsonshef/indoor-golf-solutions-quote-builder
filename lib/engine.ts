import { Configuration, Feasibility, Intake, Product, RuleResult } from "./types";

const n = (value: unknown) => typeof value === "number" ? value : Number(value);
const has = (value: unknown, text: string) => Array.isArray(value) ? value.includes(text) : value === text;
const byName = (catalog: Product[], part: string) => catalog.find(p => p.displayName.toLowerCase().includes(part.toLowerCase()))?.id;
const priced = (catalog: Product[], ids: string[]) => ids.reduce((sum, id) => sum + (catalog.find(p => p.id === id)?.priceCents || 0), 0);

export function launchMonitorPriority(intake: Intake) {
  const score = n(intake.playingAbility) < 75 ? 20 : n(intake.playingAbility) <= 80 ? 17 : n(intake.playingAbility) <= 89 ? 12 : n(intake.playingAbility) <= 99 ? 6 : 0;
  const purpose = String(intake.purpose || ""); const purposeScore = purpose.includes("improvement") ? (purpose.includes("entertainment") ? 15 : 25) : purpose.includes("entertainment") ? 0 : 0;
  const accuracy = (Math.max(1, n(intake.ballAccuracy) || 1) - 1) * 5 + (Math.max(1, n(intake.clubAccuracy) || 1) - 1) * 5;
  const development = intake.development === "strong" ? 5 : intake.development === "moderate" ? 3 : 0;
  const outcome = intake.outcome === "handicap" ? 10 : 0;
  return { score: score + purposeScore + accuracy + development + outcome, band: score + purposeScore + accuracy + development + outcome >= 80 ? "very high" : score + purposeScore + accuracy + development + outcome >= 60 ? "high" : score + purposeScore + accuracy + development + outcome >= 40 ? "moderate" : "lower" };
}

export function recommend(intake: Intake, catalog: Product[]): Configuration[] {
  const height = n(intake.clearHeightInches), width = n(intake.widthInches), depth = n(intake.depthInches);
  const bothHands = has(intake.handedness, "both") || has(intake.handedness, "left");
  const baseRules: RuleResult[] = [];
  if (!height) baseRules.push({ id: "HEIGHT_UNKNOWN", outcome: "review", title: "Clear height needed", detail: "Measure clear height across the swing and mounting areas after flooring buildup.", needed: ["clear height", "floor buildup"] });
  else if (height < 108) baseRules.push({ id: "LM_HEIGHT_001", outcome: "exclude", title: "Below standard overhead threshold", detail: `${height} in clear height is below 108 in; exclude standard overhead monitors.` });
  else baseRules.push({ id: "LM_HEIGHT_001", outcome: "pass", title: "Standard overhead threshold", detail: `${height} in meets the inclusive 108 in screening threshold.` });
  if (!depth) baseRules.push({ id: "DEPTH_UNKNOWN", outcome: "review", title: "Depth needs review", detail: "Do not infer swing clearance or projector throw from a photo." , needed: ["room depth", "swing clearance", "mount positions"] });
  if (bothHands && width && width < 180) baseRules.push({ id: "HANDEDNESS_WIDTH", outcome: "review", title: "Narrow both-handed room", detail: `${width} in width needs model-specific two-zone evidence; Falcon, iO Duo, ProTee VX slider and dual floor units are conditional only.` });
  const physicalExcluded = baseRules.some(r => r.outcome === "exclude");
  const install = intake.installation === "professional" ? "E — Complete professional installation" : intake.installation === "diy" && !baseRules.some(r => r.outcome === "review") ? "A — Full DIY (review task-level safety)" : "D — Partial professional installation";
  const selectedMonitor = physicalExcluded ? byName(catalog, "GC3") : height && height >= 114 ? byName(catalog, "GCFalcon") : byName(catalog, "GC3");
  const pc = byName(catalog, String(intake.resolution || "").includes("4K") ? "4K Gaming PC NVIDIA 5070" : "Gaming PC NVIDIA 5060TI");
  const projector = byName(catalog, String(intake.resolution || "").includes("4K") ? "BenQ AK700ST" : "Panasonic PT");
  const cage = byName(catalog, intake.roomType === "garage" ? "Pro Cage" : "DIY Cage");
  const screen = byName(catalog, "Premium Impact Screen");
  const touchscreen = byName(catalog, "Touchscreen");
  const ids = [selectedMonitor, pc, projector, cage, screen].filter((x): x is string => Boolean(x));
  const feasibility: Feasibility = physicalExcluded ? "excluded" : baseRules.some(r => r.outcome === "review") ? "needs_review" : "verified";
  const pending = [...baseRules.filter(r => r.outcome === "review").map(r => r.title), "Screen/cage formulas require measured dimensions", "Software compatibility and recurring price require verified evidence"];
  const priority = launchMonitorPriority(intake);
  const primary: Configuration = { id: "primary", name: "Balanced simulator", feasibility, reason: `Launch-monitor upgrade priority: ${priority.band} (${priority.score}/100 provisional profile). ${install}`, productIds: ids, optionalIds: touchscreen ? [touchscreen] : [], knownTotalCents: priced(catalog, ids), pending, rules: baseRules, installation: install };
  const valueMonitor = byName(catalog, "EYE MINI Lite") || byName(catalog, "GC3");
  const value = { ...primary, id: "value", name: "Value-focused floor monitor", reason: "Preserves core practice use while carrying required protection and installation review.", productIds: [valueMonitor, pc, projector, cage].filter((x): x is string => Boolean(x)), knownTotalCents: priced(catalog, [valueMonitor, pc, projector, cage].filter((x): x is string => Boolean(x))) };
  const premiumMonitor = byName(catalog, "Trackman IO-Pro") || selectedMonitor;
  const premium = { ...primary, id: "premium", name: "Premium accuracy configuration", reason: "Higher accuracy/upgrade path; only recommend after model-specific fit and software evidence are confirmed.", productIds: [premiumMonitor, pc, projector, cage, screen].filter((x): x is string => Boolean(x)), knownTotalCents: priced(catalog, [premiumMonitor, pc, projector, cage, screen].filter((x): x is string => Boolean(x))), feasibility: feasibility === "verified" ? "needs_review" : feasibility };
  return [primary, value, premium];
}
