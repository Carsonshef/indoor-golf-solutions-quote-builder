import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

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
    const { data: invite, error: createError } = await service.from("questionnaire_invites").insert({ operator_id: identity.user!.id, customer_name: String(customerName || "").trim(), customer_email: email }).select("id, token").single();
    if (createError || !invite) throw createError || new Error("Could not create the questionnaire link.");
    const appUrl = Deno.env.get("APP_URL")?.replace(/\/$/, "");
    if (!appUrl) throw new Error("APP_URL is not configured for this Supabase project.");
    const questionnaireUrl = `${appUrl}/customer/?invite=${invite.token}`;
    const name = String(customerName || "").trim() || "there";
    const signature = operator.display_name || "the Indoor Golf Solutions team";
    const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: Deno.env.get("EMAIL_FROM"), to: [email], subject: "Your Indoor Golf Solutions questionnaire", html: `<p>Hello ${name},</p><p>Please complete this short questionnaire so we can prepare the right indoor golf setup for your space.</p><p><a href="${questionnaireUrl}">Complete your questionnaire</a></p><p>This private link expires in 30 days.</p><p>Thank you,<br>${signature}</p>` }) });
    if (!response.ok) { await service.from("questionnaire_invites").delete().eq("id", invite.id); return json({ error: "Email provider rejected the send. Check its configured sender domain." }, 502); }
    return json({ id: invite.id });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not send the questionnaire." }, 500); }
});
