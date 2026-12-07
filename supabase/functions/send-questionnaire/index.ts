import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]!);

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const api = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: request.headers.get("Authorization") || "" } } });
    const { data: identity } = await api.auth.getUser();
    const { data: operator } = await api.from("profiles").select("role, active, display_name").eq("id", identity.user?.id || "").maybeSingle();
    if (!operator?.active || !["owner", "operator"].includes(operator.role)) return json({ error: "Only an active operator can send questionnaires." }, 403);
    const { customerName, customerEmail } = await request.json();
    const email = String(customerEmail || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid customer email address." }, 400);
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: rows } = await service.from("app_settings").select("key,value").in("key", ["RESEND_API_KEY", "EMAIL_FROM", "APP_URL"]);
    const stored = Object.fromEntries((rows || []).map(r => [r.key, r.value]));
    const apiKey = stored.RESEND_API_KEY || Deno.env.get("RESEND_API_KEY");
    const from = stored.EMAIL_FROM || Deno.env.get("EMAIL_FROM");
    const appUrl = (stored.APP_URL || Deno.env.get("APP_URL") || "").replace(/\/$/, "");
    if (!apiKey || !from || !appUrl) return json({ error: "Email is not set up yet. The owner can add it in Settings." }, 400);

    const { data: invite, error: createError } = await service.from("questionnaire_invites").insert({ operator_id: identity.user!.id, customer_name: String(customerName || "").trim(), customer_email: email }).select("id, token").single();
    if (createError || !invite) throw createError || new Error("Could not create the questionnaire link.");
    const questionnaireUrl = `${appUrl}/customer/?invite=${invite.token}`;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [email], subject: "Your Indoor Golf Solutions questionnaire", html: `<p>Hello ${esc(String(customerName || "").trim()) || "there"},</p><p>Please complete this short questionnaire so we can prepare the right indoor golf setup for your space.</p><p><a href="${questionnaireUrl}">Complete your questionnaire</a></p><p>This private link expires in 30 days.</p><p>Thank you,<br>${esc(operator.display_name) || "the Indoor Golf Solutions team"}</p>` }),
    });
    if (!response.ok) { await service.from("questionnaire_invites").delete().eq("id", invite.id); return json({ error: "Email provider rejected the send. Check Settings." }, 502); }
    return json({ id: invite.id });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not send the questionnaire." }, 500); }
});
