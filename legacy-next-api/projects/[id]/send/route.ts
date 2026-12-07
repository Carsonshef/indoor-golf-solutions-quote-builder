import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { getProject, saveProject } from "../../../../../lib/db";
import { Configuration } from "../../../../../lib/types";

export const runtime = "nodejs";
const money=(c:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(c/100);

function conceptAttachment(image: unknown) {
  if (typeof image !== "string") return undefined;
  const matched = image.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  return matched ? { filename: "indoor-golf-room-concept.png", content: Buffer.from(matched[2], "base64"), contentType: matched[1] } : undefined;
}

export async function POST(req: NextRequest, ctx: { params: Promise<{id:string}> }) {
  const id=(await ctx.params).id;
  const project=getProject(id);
  if(!project) return NextResponse.json({error:"Project not found"},{status:404});
  if(project.status!=="Ready for customer") return NextResponse.json({error:"Mark this project Ready for customer and save it before sending."},{status:409});
  if(!project.email) return NextResponse.json({error:"Add a customer email address before sending."},{status:400});
  if(!process.env.GMAIL_USER||!process.env.GMAIL_APP_PASSWORD) return NextResponse.json({error:"Email is not configured yet. Add GMAIL_USER and GMAIL_APP_PASSWORD to .env.local, then restart the app."},{status:503});
  const body=await req.json() as { configuration?: Configuration; expectedRevision?: number };
  if(!body.configuration) return NextResponse.json({error:"A selected configuration is required."},{status:400});
  if(body.expectedRevision!==project.revision) return NextResponse.json({error:"This project changed in another tab. Refresh before sending."},{status:409});
  const config=body.configuration;
  const transport=nodemailer.createTransport({service:"gmail",auth:{user:process.env.GMAIL_USER,pass:process.env.GMAIL_APP_PASSWORD}});
  const attachment=conceptAttachment(project.design?.roomConceptImage);
  await transport.sendMail({
    from:process.env.EMAIL_FROM||process.env.GMAIL_USER,
    to:project.email,
    subject:`Your Indoor Golf Solutions concept — ${config.name}`,
    text:`Hello ${project.customerName||"there"},\n\nYour Indoor Golf Solutions concept is ready for review. Known equipment subtotal: ${money(config.knownTotalCents)}.\n\nBefore a confirmed proposal, we will review: ${config.pending.join("; ")||"final site details"}.\n\nThis visual concept is subject to final site measurement and installation review.\n\nThank you,\nIndoor Golf Solutions`,
    html:`<p>Hello ${project.customerName||"there"},</p><p>Your <strong>Indoor Golf Solutions concept</strong> is ready for review.</p><p>Known equipment subtotal: <strong>${money(config.knownTotalCents)}</strong>.</p><p>Before a confirmed proposal, we will review: ${config.pending.map(p=>`<br>• ${p}`).join("")||"final site details"}.</p><p>This visual concept is subject to final site measurement and installation review.</p><p>Thank you,<br>Indoor Golf Solutions</p>`,
    attachments:attachment?[attachment]:[]
  });
  try { return NextResponse.json(saveProject({...project,status:"Sent"},project.revision)); }
  catch (error) { return NextResponse.json({error:error instanceof Error?error.message:"Email sent but the project could not be marked sent. Check the project status before sending again."},{status:409}); }
}
