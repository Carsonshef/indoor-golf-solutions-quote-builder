import { gregCatalog } from "./catalog";
import { recommend } from "./engine";
import { Configuration, Project } from "./types";
import { ensureAnonymousSession, signedRoomImage, supabase, supabaseConfigured } from "./supabase";

type ProjectRow = {
  id: string; created_at: string; updated_at: string; revision: number; status: Project["status"];
  customer_name: string; email: string; phone: string; location: string; timeline: string; notes: string;
  intake: Project["intake"]; selected_config_id?: string | null; preview_choice?: Project["previewChoice"] | null;
  approval_note?: string | null; design?: Project["design"] | null;
};

const fromRow = (row: ProjectRow): Project => ({
  id: row.id, createdAt: row.created_at, updatedAt: row.updated_at, revision: row.revision, status: row.status,
  customerName: row.customer_name, email: row.email, phone: row.phone || "", location: row.location || "",
  timeline: row.timeline || "", notes: row.notes || "", intake: row.intake || {},
  selectedConfigId: row.selected_config_id || undefined, previewChoice: row.preview_choice || "none",
  approvalNote: row.approval_note || undefined, design: row.design || {},
});

// Signed photo links expire, so only the storage paths are saved; links are re-created whenever a project is loaded.
const stripSignedUrls = (design: Project["design"]) => { const { roomSourcePhoto, roomConceptImage, ...rest } = design || {}; void roomSourcePhoto; void roomConceptImage; return rest; };

const toRow = (project: Project) => ({
  customer_name: project.customerName, email: project.email, phone: project.phone, location: project.location,
  timeline: project.timeline, notes: project.notes, intake: project.intake, selected_config_id: project.selectedConfigId || null,
  preview_choice: project.previewChoice || "none", approval_note: project.approvalNote || null, design: stripSignedUrls(project.design),
});

export type TeamMember = { id: string; email: string | null; display_name: string | null; role: "owner" | "operator" | "customer"; active: boolean };
export type AppSettings = { OPENAI_VISION_MODEL: string; EMAIL_FROM: string; APP_URL: string; hasOpenAIKey: boolean; hasResendKey: boolean };

async function withImages(project: Project): Promise<Project> {
  const design = { ...(project.design || {}) };
  const sourcePath = typeof design.roomSourcePath === "string" ? design.roomSourcePath : "";
  const conceptPath = typeof design.roomConceptPath === "string" ? design.roomConceptPath : "";
  if (sourcePath) design.roomSourcePhoto = await signedRoomImage(sourcePath);
  if (conceptPath) design.roomConceptImage = await signedRoomImage(conceptPath);
  return { ...project, design };
}

export async function cloudBootstrap() {
  const { data, error } = await supabase().from("projects").select("*").order("updated_at", { ascending: false });
  if (error) throw error;
  const projects = await Promise.all((data as ProjectRow[]).map(row => withImages(fromRow(row))));
  return { catalog: gregCatalog, catalogMode: "Cloud catalog", projects };
}

export async function saveCloudProject(project: Project) {
  const { data, error } = await supabase().from("projects").update({ ...toRow(project), revision: project.revision + 1, updated_at: new Date().toISOString() })
    .eq("id", project.id).eq("revision", project.revision).select().single();
  if (error) throw error;
  return withImages(fromRow(data as ProjectRow));
}

export async function deleteCloudProject(id: string) {
  const { error } = await supabase().from("projects").delete().eq("id", id);
  if (error) throw error;
}

export async function createCustomerProject(project: Omit<Project, "id" | "createdAt" | "updatedAt" | "revision" | "status">) {
  const session = await ensureAnonymousSession();
  const { data, error } = await supabase().from("projects").insert({
    ...toRow({ ...project, id: "", createdAt: "", updatedAt: "", revision: 0, status: "Needs review" }), owner_id: session.user.id,
  }).select().single();
  if (error) throw error;
  return fromRow(data as ProjectRow);
}

export async function createBlankCustomerProject(customerName: string, email: string) {
  return createCustomerProject({ customerName: customerName || "New customer", email, phone: "", location: "", timeline: "", notes: "", intake: {}, design: {}, previewChoice: "none" });
}

export function recommendations(intake: Project["intake"]): Configuration[] {
  return recommend(intake, gregCatalog);
}

export async function createRoomConcept(image: string, comment: string) {
  await ensureAnonymousSession();
  const { data, error } = await supabase().functions.invoke("room-concept", { body: { image, comment, consent: true } });
  if (error) throw await readFunctionError(error);
  if (!data?.sourcePath || !data?.conceptPath) throw new Error("The image service did not return saved room images.");
  return { sourcePath: String(data.sourcePath), conceptPath: String(data.conceptPath), sourceUrl: await signedRoomImage(String(data.sourcePath)), conceptUrl: await signedRoomImage(String(data.conceptPath)) };
}

export async function retryRoomConcept(sourcePath: string, comment: string) {
  const { data, error } = await supabase().functions.invoke("room-concept", { body: { sourcePath, comment, consent: true } });
  if (error) throw await readFunctionError(error);
  if (!data?.conceptPath) throw new Error("The image service did not return a concept image.");
  return { conceptPath: String(data.conceptPath), conceptUrl: await signedRoomImage(String(data.conceptPath)) };
}

export async function sendCloudProposal(project: Project) {
  const { data, error } = await supabase().functions.invoke("send-proposal", { body: { projectId: project.id, expectedRevision: project.revision } });
  if (error) throw await readFunctionError(error);
  if (data?.error) throw new Error(data.error);
  return withImages(fromRow(data as ProjectRow));
}

export async function loadTeam() {
  const { data, error } = await supabase().from("profiles").select("id,email,display_name,role,active").not("email", "is", null).order("created_at");
  if (error) throw error;
  return data as TeamMember[];
}

export async function sendQuestionnaire(customerName: string, customerEmail: string) {
  const { data, error } = await supabase().functions.invoke("send-questionnaire", { body: { customerName, customerEmail } });
  if (error) throw await readFunctionError(error);
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function submitQuestionnaire(inviteToken: string, project: Omit<Project, "id" | "createdAt" | "updatedAt" | "revision" | "status">) {
  const { data, error } = await supabase().functions.invoke("submit-questionnaire", { body: { inviteToken, customerName: project.customerName, email: project.email, phone: project.phone, location: project.location, timeline: project.timeline, notes: project.notes, intake: project.intake, design: stripSignedUrls(project.design) } });
  if (error) throw await readFunctionError(error);
  if (data?.error) throw new Error(data.error);
  return fromRow(data as ProjectRow);
}

export async function setMemberRole(id: string, role: "operator" | "customer") {
  const { error } = await supabase().from("profiles").update({ role }).eq("id", id);
  if (error) throw error;
}

export async function getSettings() { return callSettings({ action: "get" }) as Promise<AppSettings>; }
export async function saveSettings(values: Record<string, string>, clear: string[]) { return callSettings({ action: "save", values, clear }) as Promise<AppSettings>; }
export async function testSettings(action: "test-openai" | "test-email") { return callSettings({ action }) as Promise<{ ok: boolean; message: string }>; }
async function callSettings(body: Record<string, unknown>) {
  const { data, error } = await supabase().functions.invoke("settings", { body });
  if (error) throw await readFunctionError(error);
  if (data?.error) throw new Error(data.error);
  return data;
}

// Edge Function errors arrive as a generic message; this pulls out the real one the function returned.
async function readFunctionError(error: unknown) {
  const response = (error as { context?: Response })?.context;
  if (response && typeof response.json === "function") { try { const body = await response.json(); if (body?.error) return new Error(body.error); } catch { /* fall through */ } }
  return error instanceof Error ? error : new Error("Request failed.");
}
