import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const api = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: request.headers.get("Authorization") || "" } } });
    const { data: identity } = await api.auth.getUser();
    const { data: owner } = await api.from("profiles").select("role, active").eq("id", identity.user?.id || "").maybeSingle();
    if (owner?.role !== "owner" || !owner.active) return json({ error: "Only an active owner can invite operators." }, 403);
    const { email, displayName } = await request.json();
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return json({ error: "Enter a valid operator email address." }, 400);
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: invitation, error: inviteError } = await service.auth.admin.inviteUserByEmail(normalizedEmail, { redirectTo: Deno.env.get("APP_URL") });
    if (inviteError || !invitation.user) return json({ error: inviteError?.message || "Could not create the operator invitation." }, 400);
    const { error: profileError } = await service.from("profiles").upsert({ id: invitation.user.id, role: "operator", email: normalizedEmail, display_name: String(displayName || "").trim(), active: true });
    if (profileError) throw profileError;
    return json({ id: invitation.user.id, email: normalizedEmail });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not invite the operator." }, 500); }
});
