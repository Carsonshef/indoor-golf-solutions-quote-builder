import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]!);

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const api = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: request.headers.get("Authorization") || "" } } });
    const { data: identity } = await api.auth.getUser();
    const { data: profile } = await api.from("profiles").select("role, active").eq("id", identity.user?.id || "").maybeSingle();
    if (!profile?.active || !["owner", "operator"].includes(profile.role)) return json({ error: "Only an active operator can send a proposal." }, 403);
    const { projectId, expectedRevision } = await request.json();
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: project } = await service.from("projects").select("*").eq("id", projectId).maybeSingle();
    if (!project) return json({ error: "Project not found." }, 404);
    if (profile.role !== "owner" && project.assigned_operator_id !== identity.user?.id) return json({ error: "This project belongs to another operator." }, 403);
    if (project.status !== "Ready for customer") return json({ error: "Save the project as Ready for customer before sending. It may already have been sent." }, 409);
    if (project.revision !== expectedRevision) return json({ error: "This project changed since you reviewed it. Reload and review again." }, 409);
    // The email is built only from the saved, operator-approved setup, never from what the browser sends now.
    const config = project.design?.approvedConfiguration;
    if (!config || config.id !== project.selected_config_id || config.feasibility === "excluded") return json({ error: "Choose a setup and save the approval before sending." }, 409);
    const { data: rows } = await service.from("app_settings").select("key,value").in("key", ["RESEND_API_KEY", "EMAIL_FROM"]);
    const stored = Object.fromEntries((rows || []).map(r => [r.key, r.value]));
    const apiKey = stored.RESEND_API_KEY || Deno.env.get("RESEND_API_KEY");
    const from = stored.EMAIL_FROM || Deno.env.get("EMAIL_FROM");
    if (!apiKey || !from) return json({ error: "Email is not set up yet. The owner can add it in Settings." }, 400);

    // Claim the send first so a double click or retry cannot email the customer twice.
    const { data: claimed } = await service.from("projects").update({ status: "Sent", revision: project.revision + 1, updated_at: new Date().toISOString() })
      .eq("id", project.id).eq("status", "Ready for customer").eq("revision", project.revision).select().maybeSingle();
    if (!claimed) return json({ error: "This proposal was already sent or changed." }, 409);
    const total = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(config.knownTotalCents || 0) / 100);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `proposal-${project.id}-${project.revision}` },
      body: JSON.stringify({ from, to: [project.email], subject: `Your Indoor Golf Solutions concept — ${config.name}`, html: `<p>Hello ${esc(project.customer_name) || "there"},</p><p>Your Indoor Golf Solutions concept is ready for review.</p><p>Known equipment subtotal: <strong>${total}</strong>.</p><p>This concept is subject to final site measurement and installation review.</p><p>Thank you,<br>Indoor Golf Solutions</p>` }),
    });
    if (!response.ok) {
      await service.from("projects").update({ status: "Ready for customer", revision: claimed.revision + 1, updated_at: new Date().toISOString() }).eq("id", project.id);
      return json({ error: "Email provider rejected the send. Nothing was sent; check Settings." }, 502);
    }
    return json(claimed);
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not send the proposal." }, 500); }
});
