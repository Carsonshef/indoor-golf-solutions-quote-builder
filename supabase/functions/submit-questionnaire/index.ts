import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { inviteToken, customerName, email, phone, location, timeline, notes, intake, design } = await request.json();
    if (!String(customerName || "").trim() || !String(email || "").trim()) return json({ error: "Your name and email are required." }, 400);
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (!inviteToken) return json({ error: "Use the private questionnaire link sent by your indoor golf representative." }, 400);
    const { data: invite } = await service.from("questionnaire_invites").select("id, operator_id, customer_email").eq("token", inviteToken).is("completed_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
    if (!invite) return json({ error: "This questionnaire link is invalid, expired, or was already used." }, 410);
    if (invite.customer_email.toLowerCase() !== String(email).trim().toLowerCase()) return json({ error: "Please use the email address that received this questionnaire." }, 400);
    // Claim the link atomically so it works only once; release it if saving fails.
    const { data: claimed } = await service.from("questionnaire_invites").update({ completed_at: new Date().toISOString() }).eq("id", invite.id).is("completed_at", null).select("id").maybeSingle();
    if (!claimed) return json({ error: "This questionnaire link was already used." }, 410);
    const assignedOperatorId = invite.operator_id;
    const { data: project, error } = await service.from("projects").insert({ owner_id: assignedOperatorId, assigned_operator_id: assignedOperatorId, customer_name: String(customerName).trim(), email: String(email).trim().toLowerCase(), phone: String(phone || ""), location: String(location || ""), timeline: String(timeline || ""), notes: String(notes || ""), intake: intake || {}, design: design || {}, status: "Needs review" }).select().single();
    if (error) { await service.from("questionnaire_invites").update({ completed_at: null }).eq("id", invite.id); throw error; }
    return json(project);
  } catch (error) { return json({ error: error instanceof Error ? error.message : "We could not save your questionnaire." }, 500); }
});
