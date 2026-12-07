import { NextRequest, NextResponse } from "next/server";
import { allCatalog } from "../../../lib/db";
import { recommend } from "../../../lib/engine";
export async function POST(req: NextRequest) { const intake=(await req.json()).intake || {}; const catalog=allCatalog("greg"); return NextResponse.json({ configurations: recommend(intake, catalog.length ? catalog : allCatalog("demo")) }); }
