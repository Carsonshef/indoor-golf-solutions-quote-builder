import { NextRequest, NextResponse } from "next/server";
import { deleteProject, getProject, saveProject } from "../../../../lib/db";
export async function GET(_: NextRequest, ctx: { params: Promise<{id: string}> }) { const project=getProject((await ctx.params).id); return project ? NextResponse.json(project) : NextResponse.json({error:"Not found"},{status:404}); }
export async function PUT(req: NextRequest, ctx: { params: Promise<{id: string}> }) { const current=getProject((await ctx.params).id); if(!current) return NextResponse.json({error:"Not found"},{status:404}); const body=await req.json(); try { return NextResponse.json(saveProject({...current,...body,id:current.id,createdAt:current.createdAt}, body.expectedRevision)); } catch(e) { return NextResponse.json({error:e instanceof Error?e.message:"Save failed"},{status:409}); } }
export async function DELETE(_: NextRequest, ctx: { params: Promise<{id: string}> }) {
  const id = (await ctx.params).id;
  return deleteProject(id) ? new NextResponse(null, { status: 204 }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
