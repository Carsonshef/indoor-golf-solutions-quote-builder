export type Feasibility = "verified" | "needs_review" | "excluded";
export type PriceCompleteness = "known_subtotal" | "provisional_range" | "complete_total";
export type ProjectStatus = "Draft" | "Needs review" | "Ready for customer" | "Sent" | "Accepted" | "Design ready";
export type Product = { id: string; sku: string; category: string; sourceName: string; displayName: string; priceCents?: number; priceType: "fixed" | "formula" | "range" | "tbd"; unit: string; formula?: string; notes?: string; metadata?: Record<string, string | number | boolean>; active: boolean; sourceRow: string; state: "confirmed" | "pending" | "ambiguous" };
export type Intake = Record<string, string | number | string[] | boolean | undefined>;
export type RuleResult = { id: string; outcome: "pass" | "review" | "exclude"; title: string; detail: string; needed?: string[] };
export type Configuration = { id: string; name: string; feasibility: Feasibility; reason: string; productIds: string[]; optionalIds: string[]; knownTotalCents: number; pending: string[]; rules: RuleResult[]; installation: string };
export type Project = { id: string; createdAt: string; updatedAt: string; revision: number; status: ProjectStatus; customerName: string; email: string; phone: string; location: string; timeline: string; notes: string; intake: Intake; selectedConfigId?: string; previewChoice?: "none" | "local_overlay" | "approved"; approvalNote?: string; design?: Record<string, string | number>; };
