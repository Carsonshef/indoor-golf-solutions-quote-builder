import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json({
    openAI: Boolean(process.env.OPENAI_API_KEY),
    gmail: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
    gmailUser: process.env.GMAIL_USER ? process.env.GMAIL_USER.replace(/(^.).*(@.*$)/, "$1…$2") : null
  });
}
