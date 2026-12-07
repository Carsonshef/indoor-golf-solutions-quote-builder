import { NextResponse } from "next/server";
import { allCatalog, catalogVersions, listProjects } from "../../../lib/db";
export const dynamic = "force-dynamic";
export async function GET() { const greg = allCatalog("greg"); return NextResponse.json({ catalog: greg.length ? greg : allCatalog("demo"), catalogMode: greg.length ? "Greg catalog V1" : "Synthetic demo catalog", projects: listProjects(), versions: catalogVersions() }); }
