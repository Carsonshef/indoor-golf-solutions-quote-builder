import { NextRequest, NextResponse } from "next/server";
import { saveProject } from "../../../lib/db";
import { Project } from "../../../lib/types";
export async function POST(req: NextRequest) { const body = await req.json(); const now = new Date().toISOString(); const project: Project = { id: crypto.randomUUID(), createdAt: now, updatedAt: now, revision: 0, status: "Draft", customerName: body.customerName || "New customer", email: body.email || "", phone: "", location: "", timeline: "", notes: "", intake: {} }; return NextResponse.json(saveProject(project)); }
