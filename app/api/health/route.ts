import { NextResponse } from "next/server";
import { loadKnowledgeIndex } from "@/lib/knowledge-engine";
import { isGeminiConfigured } from "@/lib/embedding-service";
import { isPublicOnlyDeployment } from "@/lib/access-control";

export const runtime = "nodejs";

export async function GET() {
  const index = loadKnowledgeIndex();

  return NextResponse.json({
    status: "ok",
    institution: index.institution,
    geminiConfigured: isGeminiConfigured(),
    publicOnlyDeployment: isPublicOnlyDeployment(),
    knowledgeBase: {
      generatedAt: index.generatedAt,
      embeddingModel: index.embeddingModel,
      embeddingDimensions: index.embeddingDimensions,
      embeddingProvider: index.embeddingProvider,
      publishedDocumentsIndexed: index.publishedDocumentsIndexed,
      totalChunks: index.totalChunks
    }
  });
}
