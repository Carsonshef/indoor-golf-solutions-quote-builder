import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const SECRETS = ["OPENAI_API_KEY", "RESEND_API_KEY"];
const PLAIN = ["OPENAI_VISION_MODEL", "EMAIL_FROM", "APP_URL", "INTAKE_OPERATOR_ID"];
const KEYS = [...SECRETS, ...PLAIN];

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const api = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: request.headers.get("Authorization") || "" } } });
    const { data: identity } = await api.auth.getUser();
    const { data: owner } = await api.from("profiles").select("role, active").eq("id", identity.user?.id || "").maybeSingle();
    if (owner?.role !== "owner" || !owner.active) return json({ error: "Only the account owner can change settings." }, 403);
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await request.json();

    // Keys saved on the Settings screen live in app_settings (service role only); Supabase secrets still work as a fallback.
    async function load() {
      const { data } = await service.from("app_settings").select("key,value").in("key", KEYS);
      const stored = Object.fromEntries((data || []).map(r => [r.key, r.value]));
      return (key: string): string => stored[key] || Deno.env.get(key) || "";
    }

    if (body.action === "save") {
      const values = (body.values || {}) as Record<string, unknown>;
      const clear = new Set<string>(Array.isArray(body.clear) ? body.clear : []);
      const intakeOperatorId = typeof values.INTAKE_OPERATOR_ID === "string" ? values.INTAKE_OPERATOR_ID.trim() : "";
      if (intakeOperatorId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intakeOperatorId)) return json({ error: "The intake operator must be a profile UUID." }, 400);
      if (intakeOperatorId) {
        const { data: intakeOperator } = await service.from("profiles").select("role,active").eq("id", intakeOperatorId).maybeSingle();
        if (!intakeOperator?.active || !["owner", "operator"].includes(intakeOperator.role)) return json({ error: "Choose an active owner or operator for public intake routing." }, 400);
      }
      for (const key of KEYS) {
        const value = typeof values[key] === "string" ? (values[key] as string).trim() : "";
        // A blank secret means "keep the saved one"; a blank plain field means "remove it".
        if (clear.has(key) || (!value && !SECRETS.includes(key))) await service.from("app_settings").delete().eq("key", key);
        else if (value) {
          const { error } = await service.from("app_settings").upsert({ key, value, updated_at: new Date().toISOString() });
          if (error) throw error;
        }
      }
    }

    const get = await load();
    if (body.action === "test-openai") {
      if (!get("OPENAI_API_KEY") || !get("OPENAI_VISION_MODEL")) return json({ error: "Save an OpenAI key and model first." }, 400);
      const r = await fetch(`https://api.openai.com/v1/models/${encodeURIComponent(get("OPENAI_VISION_MODEL"))}`, { headers: { Authorization: `Bearer ${get("OPENAI_API_KEY")}` } });
      return r.ok ? json({ ok: true, message: "OpenAI accepted the key and model." }) : json({ error: `OpenAI said no (${r.status}). Check the key and the model name.` }, 400);
    }
    if (body.action === "test-email") {
      if (!get("RESEND_API_KEY") || !get("EMAIL_FROM")) return json({ error: "Save a Resend key and sender address first." }, 400);
      const to = identity.user?.email;
      if (!to) return json({ error: "Your account has no email address." }, 400);
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${get("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: get("EMAIL_FROM"), to: [to], subject: "Indoor Golf Solutions test email", html: "<p>Your email settings work.</p>" }) });
      return r.ok ? json({ ok: true, message: `Test email sent to ${to}.` }) : json({ error: "Resend rejected the email. Check the key and that the sender domain is verified." }, 400);
    }
    return json({ OPENAI_VISION_MODEL: get("OPENAI_VISION_MODEL"), EMAIL_FROM: get("EMAIL_FROM"), APP_URL: get("APP_URL"), INTAKE_OPERATOR_ID: get("INTAKE_OPERATOR_ID"), hasOpenAIKey: Boolean(get("OPENAI_API_KEY")), hasResendKey: Boolean(get("RESEND_API_KEY")) });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not update settings." }, 500); }
});
