import { NextRequest, NextResponse } from "next/server";
import { getProject, saveQuote } from "../../../lib/db";
export async function POST(req: NextRequest) { const body=await req.json(); const project=getProject(body.projectId); if(!project) return NextResponse.json({error:"Project not found"},{status:404}); return NextResponse.json(saveQuote(project.id, { project, configuration: body.configuration, snapshotAt: new Date().toISOString(), operatorApproval: body.approvalNote || "Preliminary estimate pending review" })); }
