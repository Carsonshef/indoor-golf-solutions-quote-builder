import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = request.headers.get("Authorization") || "";
    const api = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: identity } = await api.auth.getUser();
    const { data: profile } = await api.from("profiles").select("role, active").eq("id", identity.user?.id || "").maybeSingle();
    if (!profile?.active || !["owner", "operator"].includes(profile.role)) return json({ error: "Only an active operator can send a proposal." }, 403);
    const { projectId, configuration } = await request.json();
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: project, error } = await service.from("projects").select("*").eq("id", projectId).single();
    if (error || !project) return json({ error: "Project not found." }, 404);
    if (profile.role !== "owner" && project.assigned_operator_id !== identity.user?.id) return json({ error: "This project belongs to another operator." }, 403);
    const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: Deno.env.get("EMAIL_FROM"), to: [project.email], subject: `Your Indoor Golf Solutions concept — ${configuration.name}`, html: `<p>Hello ${project.customer_name || "there"},</p><p>Your Indoor Golf Solutions concept is ready for review.</p><p>Known equipment subtotal: <strong>${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(configuration.knownTotalCents / 100)}</strong>.</p><p>This visual concept is subject to final site measurement and installation review.</p><p>Thank you,<br>Indoor Golf Solutions</p>` }) });
    if (!response.ok) return json({ error: "Email provider rejected the send. Check its configured sender domain." }, 502);
    const { data: sent, error: updateError } = await service.from("projects").update({ status: "Sent", revision: project.revision + 1, updated_at: new Date().toISOString() }).eq("id", project.id).eq("revision", project.revision).select().single();
    if (updateError) throw updateError;
    return json(sent);
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not send the proposal." }, 500); }
});
