import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const bytesFromDataUrl = (value: string) => Uint8Array.from(atob(value.split(",")[1] || ""), c => c.charCodeAt(0));

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = request.headers.get("Authorization") || "";
    const api = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: identity, error: identityError } = await api.auth.getUser();
    if (identityError || !identity.user) return json({ error: "Sign in is required before creating a room concept." }, 401);
    const body = await request.json() as { image?: string; sourcePath?: string; comment?: string; consent?: boolean };
    if (!body.consent) return json({ error: "Customer photo consent is required." }, 400);
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    let sourcePath = body.sourcePath;
    let sourceImage = body.image;
    if (!sourcePath && (!sourceImage || (!sourceImage.startsWith("data:image/") && !sourceImage.startsWith("http")))) return json({ error: "A valid room image is required." }, 400);
    if (sourceImage?.startsWith("data:image/")) {
      sourcePath = `intakes/${identity.user.id}/${crypto.randomUUID()}-source.png`;
      const { error } = await service.storage.from("room-images").upload(sourcePath, bytesFromDataUrl(sourceImage), { contentType: "image/png", upsert: false });
      if (error) throw error;
    } else if (sourceImage?.startsWith("http")) {
      const downloaded = await fetch(sourceImage);
      if (!downloaded.ok) return json({ error: "The saved room photo is no longer available. Ask the customer for a new photo." }, 410);
      sourcePath = `intakes/${identity.user.id}/${crypto.randomUUID()}-source.png`;
      const { error } = await service.storage.from("room-images").upload(sourcePath, new Uint8Array(await downloaded.arrayBuffer()), { contentType: downloaded.headers.get("content-type") || "image/png", upsert: false });
      if (error) throw error;
    } else {
      const { data, error } = await service.storage.from("room-images").download(sourcePath!);
      if (error) throw error;
      sourceImage = `data:${data.type || "image/png"};base64,${btoa(String.fromCharCode(...new Uint8Array(await data.arrayBuffer())))}`;
    }
    const prompt = `Create a polished visual concept for an indoor golf simulator in this exact customer room photo. Preserve architecture, walls, doors, windows, ceiling, and perspective. Add only a plausible impact screen/enclosure, projector image area, and subtle turf/tee zone. Do not imply verified dimensions, fit, or an installation plan. Customer changes: ${String(body.comment || "Create a sensible centered first concept.").slice(0, 1200)}`;
    const response = await fetch("https://api.openai.com/v1/responses", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}` }, body: JSON.stringify({ model: Deno.env.get("OPENAI_VISION_MODEL") || "gpt-6.2-astra", input: [{ role: "user", content: [{ type: "input_text", text: prompt }, { type: "input_image", image_url: sourceImage, detail: "auto" }] }], tools: [{ type: "image_generation" }] }) });
    const output = await response.json();
    if (!response.ok) return json({ error: output?.error?.message || "OpenAI could not create this room concept." }, 502);
    const generated = output?.output?.find((item: { type?: string }) => item.type === "image_generation_call")?.result;
    if (!generated) return json({ error: "No concept image was returned." }, 502);
    const conceptPath = `intakes/${identity.user.id}/${crypto.randomUUID()}-concept.png`;
    const { error: uploadError } = await service.storage.from("room-images").upload(conceptPath, Uint8Array.from(atob(generated), c => c.charCodeAt(0)), { contentType: "image/png", upsert: false });
    if (uploadError) throw uploadError;
    return json({ sourcePath, conceptPath });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not create the room concept." }, 500); }
});
