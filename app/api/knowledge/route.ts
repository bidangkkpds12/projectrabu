import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { getKnowledgeOverview } from "@/lib/knowledge-engine";

export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession();
  const overview = getKnowledgeOverview(session);
  return NextResponse.json(overview);
}
