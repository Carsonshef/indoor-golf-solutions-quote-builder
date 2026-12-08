import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const SECRETS = ["OPENAI_API_KEY"];
const PLAIN = ["OPENAI_VISION_MODEL"];
const KEYS = [...SECRETS, ...PLAIN];

Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response("ok", { headers: cors });
  try {
    const api = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      {
        global: {
          headers: {
            Authorization: request.headers.get("Authorization") || "",
          },
        },
      },
    );
    const { data: identity } = await api.auth.getUser();
    const { data: profile } = await api
      .from("profiles")
      .select("role,active")
      .eq("id", identity.user?.id || "")
      .maybeSingle();
    if (!profile?.active || !["owner", "operator"].includes(profile.role))
      return json(
        {
          error:
            "Only an approved, active owner or operator can view connections.",
        },
        403,
      );
    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const body = await request.json();
    async function load() {
      const { data } = await service
        .from("app_settings")
        .select("key,value")
        .in("key", KEYS);
      const stored = Object.fromEntries(
        (data || []).map((r) => [r.key, r.value]),
      );
      return (key: string): string => stored[key] || Deno.env.get(key) || "";
    }
    if (body.action === "save") {
      if (profile.role !== "owner")
        return json(
          {
            error:
              "Only the account owner can change app-wide OpenAI settings.",
          },
          403,
        );
      const values = (body.values || {}) as Record<string, unknown>;
      const clear = new Set<string>(
        Array.isArray(body.clear) ? body.clear : [],
      );
      for (const key of KEYS) {
        const value =
          typeof values[key] === "string" ? (values[key] as string).trim() : "";
        if (clear.has(key) || (!value && !SECRETS.includes(key)))
          await service.from("app_settings").delete().eq("key", key);
        else if (value) {
          const { error } = await service
            .from("app_settings")
            .upsert({ key, value, updated_at: new Date().toISOString() });
          if (error) throw error;
        }
      }
    }
    const get = await load();
    if (body.action === "test-openai") {
      if (profile.role !== "owner")
        return json(
          {
            error: "Only the account owner can test app-wide OpenAI settings.",
          },
          403,
        );
      if (!get("OPENAI_API_KEY") || !get("OPENAI_VISION_MODEL"))
        return json({ error: "Save an OpenAI key and model first." }, 400);
      const response = await fetch(
        `https://api.openai.com/v1/models/${encodeURIComponent(get("OPENAI_VISION_MODEL"))}`,
        { headers: { Authorization: `Bearer ${get("OPENAI_API_KEY")}` } },
      );
      return response.ok
        ? json({ ok: true, message: "OpenAI accepted the key and model." })
        : json(
            {
              error: `OpenAI said no (${response.status}). Check the key and the model name.`,
            },
            400,
          );
    }
    return json({
      OPENAI_VISION_MODEL: get("OPENAI_VISION_MODEL"),
      hasOpenAIKey: Boolean(get("OPENAI_API_KEY")),
    });
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error ? error.message : "Could not update settings.",
      },
      500,
    );
  }
});
