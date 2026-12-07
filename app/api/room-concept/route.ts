import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
type OpenAIOutput = { type?: string; result?: string };

export async function POST(req: NextRequest) {
  const { image, comment, consent } = await req.json() as { image?: string; comment?: string; consent?: boolean };
  if (!consent) return NextResponse.json({ error: "Customer consent is required before a room photo is sent for AI processing." }, { status: 400 });
  if (!image?.startsWith("data:image/")) return NextResponse.json({ error: "A valid room image is required." }, { status: 400 });
  if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: "AI room concepts are not configured yet. Add OPENAI_API_KEY to .env.local, then restart the app." }, { status: 503 });
  const prompt = `Create a polished visual concept for an indoor golf simulator in this exact customer room photo. Preserve the room architecture, walls, doors, windows, ceiling, and overall perspective. Add only a plausible impact screen/enclosure, projector image area, and subtle turf/tee zone. Do not invent room dimensions, remove access paths, or imply that the concept is a verified installation plan. This is a visual concept only. Customer requested changes: ${String(comment || "Create a sensible centered first concept.").slice(0, 1200)}`;
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: process.env.OPENAI_VISION_MODEL || "gpt-6.2-astra",
      input: [{ role: "user", content: [{ type: "input_text", text: prompt }, { type: "input_image", image_url: image, detail: "auto" }] }],
      tools: [{ type: "image_generation" }]
    })
  });
  const result = await response.json() as { error?: { message?: string }; output?: OpenAIOutput[] };
  if (!response.ok) return NextResponse.json({ error: result.error?.message || "OpenAI could not create this room concept." }, { status: 502 });
  const imageResult = result.output?.find(item => item.type === "image_generation_call")?.result;
  if (!imageResult) return NextResponse.json({ error: "No concept image was returned. Please try again with a different room photo or comment." }, { status: 502 });
  return NextResponse.json({ image: `data:image/png;base64,${imageResult}` });
}
