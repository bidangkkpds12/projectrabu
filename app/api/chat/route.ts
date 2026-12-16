import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { resolveAllowedModesForUser } from "@/lib/access-control";
import {
  EmbeddingServiceError,
  generateEmbeddingWithMode
} from "@/lib/embedding-service";
import { GeminiServiceError, generateGroundedAnswer } from "@/lib/gemini-service";
import { loadKnowledgeIndex } from "@/lib/knowledge-engine";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { retrieveTopChunks, toSourceReferences } from "@/lib/retrieval-service";
import { chatRequestSchema } from "@/lib/validation";
import type { ChatResponsePayload } from "@/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const clientId = getClientIdentifier(request);
  const rate = checkRateLimit(`chat:${clientId}`);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Batas permintaan tercapai. Mohon tunggu sebentar sebelum bertanya kembali." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body permintaan harus berupa JSON valid." }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Input pertanyaan tidak valid." },
      { status: 400 }
    );
  }

  const session = await getServerSession();
  const accessCheck = resolveAllowedModesForUser(parsed.data.mode, session);
  if (!accessCheck.allowed) {
    return NextResponse.json(
      { error: accessCheck.reason || "Akses ditolak." },
      { status: 403 }
    );
  }

  const index = loadKnowledgeIndex();
  if (index.chunks.length === 0) {
    return NextResponse.json(
      {
        error:
          "Indeks basis pengetahuan masih kosong. Hubungi administrator untuk menjalankan pemrosesan dokumen."
      },
      { status: 503 }
    );
  }

  try {
    const { vector: queryEmbedding } = await generateEmbeddingWithMode(
      parsed.data.question,
      index.embeddingProvider,
      "RETRIEVAL_QUERY"
    );

    const matches = retrieveTopChunks({
      query: parsed.data.question,
      queryEmbedding,
      chunks: index.chunks,
      mode: accessCheck.effectiveMode,
      session
    });

    if (matches.length === 0) {
      const notFoundPayload: ChatResponsePayload = {
        answer:
          "Informasi tersebut belum ditemukan pada dokumen resmi berstatus Published untuk mode layanan ini di basis pengetahuan DINAS KETAPANG saat ini. Silakan perjelas kata kunci pertanyaan atau hubungi loket layanan resmi kami.",
        mode: accessCheck.effectiveMode,
        sources: [],
        foundRelevantSources: false,
        modelUsed: "retrieval-guard",
        retrievedCount: 0,
        disclaimer:
          "Jawaban ini diberikan berdasarkan verifikasi basis pengetahuan tanpa menghasilkan asumsi di luar dokumen resmi."
      };
      return NextResponse.json(notFoundPayload);
    }

    const generated = await generateGroundedAnswer({
      question: parsed.data.question,
      mode: accessCheck.effectiveMode,
      matches,
      history: parsed.data.history
    });

    const payload: ChatResponsePayload = {
      answer: generated.answer,
      mode: accessCheck.effectiveMode,
      sources: toSourceReferences(matches),
      foundRelevantSources: true,
      modelUsed: generated.modelUsed,
      retrievedCount: matches.length,
      disclaimer:
        "Jawaban disusun berdasarkan kutipan dokumen resmi DINAS KETAPANG yang berstatus Published. Harap rujuk nomor dokumen sumber untuk keperluan hukum/administrasi formal."
    };

    return NextResponse.json(payload);
  } catch (err) {
    if (err instanceof EmbeddingServiceError || err instanceof GeminiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan internal saat memproses pertanyaan." },
      { status: 500 }
    );
  }
}
