import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const toBase64 = (bytes: Uint8Array) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const fromBase64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const api = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: request.headers.get("Authorization") || "" } } });
    const { data: identity, error: identityError } = await api.auth.getUser();
    const user = identity.user;
    if (identityError || !user) return json({ error: "Sign in is required before creating a room concept." }, 401);
    const body = await request.json() as { image?: string; sourcePath?: string; comment?: string; consent?: boolean };
    if (!body.consent) return json({ error: "Customer photo consent is required." }, 400);
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: rows } = await service.from("app_settings").select("key,value").in("key", ["OPENAI_API_KEY", "OPENAI_VISION_MODEL"]);
    const stored = Object.fromEntries((rows || []).map(r => [r.key, r.value]));
    const apiKey = stored.OPENAI_API_KEY || Deno.env.get("OPENAI_API_KEY");
    const model = stored.OPENAI_VISION_MODEL || Deno.env.get("OPENAI_VISION_MODEL");
    if (!apiKey || !model) return json({ error: "AI room concepts are not set up yet. The owner can add the OpenAI key in Settings." }, 400);

    let sourcePath = body.sourcePath;
    let sourceImage = "";
    if (sourcePath) {
      // Only the photo's uploader, the owner, or the operator assigned to a project using it may read it.
      const parts = sourcePath.split("/");
      if (parts.length !== 3 || parts[0] !== "intakes") return json({ error: "Invalid photo." }, 400);
      if (parts[1] !== user.id) {
        const { data: profile } = await service.from("profiles").select("role, active").eq("id", user.id).maybeSingle();
        let allowed = Boolean(profile?.active && profile.role === "owner");
        if (!allowed && profile?.active && profile.role === "operator") {
          const { data: projects } = await service.from("projects").select("id").eq("assigned_operator_id", user.id)
            .or(`design->>roomSourcePath.eq.${sourcePath},design->>roomConceptPath.eq.${sourcePath}`).limit(1);
          allowed = Boolean(projects?.length);
        }
        if (!allowed) return json({ error: "You do not have access to this photo." }, 403);
      }
      const { data, error } = await service.storage.from("room-images").download(sourcePath);
      if (error) return json({ error: "The saved room photo is no longer available." }, 410);
      sourceImage = `data:${data.type || "image/png"};base64,${toBase64(new Uint8Array(await data.arrayBuffer()))}`;
    } else {
      if (!body.image?.startsWith("data:image/") || body.image.length > 8_000_000) return json({ error: "A room photo under 4 MB is required." }, 400);
      sourceImage = body.image;
      sourcePath = `intakes/${user.id}/${crypto.randomUUID()}-source.png`;
      const { error } = await service.storage.from("room-images").upload(sourcePath, fromBase64(sourceImage.split(",")[1] || ""), { contentType: "image/png", upsert: false });
      if (error) throw error;
    }
    const prompt = `Create a polished visual concept for an indoor golf simulator in this exact customer room photo. Preserve architecture, walls, doors, windows, ceiling, and perspective. Add only a plausible impact screen/enclosure, projector image area, and subtle turf/tee zone. Do not imply verified dimensions, fit, or an installation plan. Customer changes: ${String(body.comment || "Create a sensible centered first concept.").slice(0, 1200)}`;
    const response = await fetch("https://api.openai.com/v1/responses", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ model, input: [{ role: "user", content: [{ type: "input_text", text: prompt }, { type: "input_image", image_url: sourceImage, detail: "auto" }] }], tools: [{ type: "image_generation" }] }) });
    const output = await response.json();
    if (!response.ok) return json({ error: output?.error?.message || "OpenAI could not create this room concept." }, 502);
    const generated = output?.output?.find((item: { type?: string }) => item.type === "image_generation_call")?.result;
    if (!generated) return json({ error: "No concept image was returned." }, 502);
    const conceptPath = `intakes/${user.id}/${crypto.randomUUID()}-concept.png`;
    const { error: uploadError } = await service.storage.from("room-images").upload(conceptPath, fromBase64(generated), { contentType: "image/png", upsert: false });
    if (uploadError) throw uploadError;
    return json({ sourcePath, conceptPath });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not create the room concept." }, 500); }
});
