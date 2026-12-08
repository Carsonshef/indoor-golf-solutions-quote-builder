import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireTeamUser, sendGmailHtml } from "../_shared/gmail.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (v: unknown) => String(v ?? "").replace(/[&<>\"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]!);

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const user = await requireTeamUser(request);
    const { projectId, expectedRevision } = await request.json();
    if (typeof projectId !== "string" || !Number.isInteger(expectedRevision)) return json({ error: "Invalid proposal request." }, 400);
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: mailbox } = await service.from("user_mailboxes").select("email,encrypted_password,iv").eq("user_id", user.id).maybeSingle();
    if (!mailbox) return json({ error: "Connect your Gmail mailbox in My email before sending a proposal." }, 400);
    const { data: project } = await service.from("projects").select("*").eq("id", projectId).maybeSingle();
    if (!project) return json({ error: "Project not found." }, 404);
    if (project.status !== "Ready for customer") return json({ error: "Save the project as Ready for customer before sending. It may already have been sent." }, 409);
    if (project.revision !== expectedRevision) return json({ error: "This project changed since you reviewed it. Reload and review again." }, 409);
    // The customer email is built only from the saved, approved configuration.
    const config = project.design?.approvedConfiguration;
    if (!config || config.id !== project.selected_config_id || config.feasibility === "excluded") return json({ error: "Choose a setup and save the approval before sending." }, 409);

    // Claim first. If Gmail reports a transport error afterwards, status stays Sent so
    // a retry cannot silently create a duplicate message with uncertain delivery.
    const { data: claimed } = await service.from("projects").update({ status: "Sent", revision: project.revision + 1, updated_at: new Date().toISOString() })
      .eq("id", project.id).eq("status", "Ready for customer").eq("revision", project.revision).select().maybeSingle();
    if (!claimed) return json({ error: "This proposal was already sent or changed." }, 409);
    const total = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(config.knownTotalCents || 0) / 100);
    try {
      await sendGmailHtml(mailbox, project.email, `Your Indoor Golf Solutions concept - ${String(config.name || "")}`, `<p>Hello ${esc(project.customer_name) || "there"},</p><p>Your Indoor Golf Solutions concept is ready for review.</p><p>Known equipment subtotal: <strong>${total}</strong>.</p><p>This concept is subject to final site measurement and installation review.</p><p>Thank you,<br>Indoor Golf Solutions</p>`);
    } catch {
      return json({ error: "Gmail delivery could not be confirmed. This project remains Sent to prevent an automatic duplicate; verify the mailbox before manually following up." }, 502);
    }
    return json(claimed);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send the proposal.";
    return json({ error: message }, /Sign in|required|approved|active/.test(message) ? 403 : 500);
  }
});
