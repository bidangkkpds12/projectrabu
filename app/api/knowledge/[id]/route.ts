import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { getDocumentDetailForUser } from "@/lib/knowledge-engine";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[A-Za-z0-9_-]{3,40}$/.test(id)) {
    return NextResponse.json({ error: "ID dokumen tidak valid." }, { status: 400 });
  }

  const session = await getServerSession();
  const detail = getDocumentDetailForUser(id, session);

  if (!detail) {
    return NextResponse.json(
      { error: "Dokumen tidak ditemukan atau Anda tidak memiliki hak akses." },
      { status: 404 }
    );
  }

  return NextResponse.json(detail);
}
