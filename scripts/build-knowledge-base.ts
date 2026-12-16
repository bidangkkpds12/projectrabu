import fs from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_CHUNK_OVERLAP_TOKENS,
  DEFAULT_CHUNK_SIZE_TOKENS,
  chunkDocumentSegments
} from "@/lib/chunking-service";
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  generateEmbeddingWithMode,
  isGeminiConfigured
} from "@/lib/embedding-service";
import { runExtractionPipeline } from "@/scripts/extract-documents";
import type { KnowledgeChunk, KnowledgeIndex, ManifestDocumentEntry } from "@/types";

async function loadLocalEnv(workspaceRoot: string) {
  for (const fileName of [".env.local", ".env"]) {
    const envPath = path.resolve(workspaceRoot, fileName);
    try {
      const content = await fs.readFile(envPath, "utf-8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    } catch {
      // Abaikan jika file .env tidak ada
    }
  }
}

async function main() {
  const workspaceRoot = process.cwd();
  await loadLocalEnv(workspaceRoot);

  const strictGemini = process.argv.includes("--strict-gemini");
  const excludeInternal = process.env.PUBLIC_ONLY_DEPLOYMENT === "true";

  const hasGemini = isGeminiConfigured();
  if (!hasGemini && strictGemini) {
    throw new Error("GEMINI_API_KEY tidak tersedia dan flag --strict-gemini aktif.");
  }

  const provider: "gemini" | "local-fallback" = hasGemini ? "gemini" : "local-fallback";
  if (!hasGemini) {
    console.warn(
      "[PERINGATAN] GEMINI_API_KEY tidak ditemukan. Menggunakan local-fallback embedding 768-dimensi untuk build indeks lokal."
    );
  }

  const extraction = await runExtractionPipeline(workspaceRoot, { excludeInternal });
  const manifestMap = new Map<string, ManifestDocumentEntry>(
    extraction.manifest.documents.map((d) => [d.docId, d])
  );

  const allChunks: KnowledgeChunk[] = [];

  for (const doc of extraction.extractedDocuments) {
    const manifestEntry = manifestMap.get(doc.docId);
    const record = extraction.processingRecords.find((r) => r.docId === doc.docId);
    if (!manifestEntry || !record) continue;

    try {
      const rawChunks = chunkDocumentSegments(
        manifestEntry,
        doc.segments,
        DEFAULT_CHUNK_SIZE_TOKENS,
        DEFAULT_CHUNK_OVERLAP_TOKENS
      );

      for (const chunk of rawChunks) {
        const embeddingInput = [
          `Dokumen: ${chunk.title} (${chunk.documentNumber}, v${chunk.version})`,
          `Kategori: ${chunk.category} | Unit: ${chunk.workUnit}`,
          `Halaman ${chunk.pageNumber} - ${chunk.section}`,
          chunk.content
        ].join("\n");

        const { vector } = await generateEmbeddingWithMode(
          embeddingInput,
          provider,
          "RETRIEVAL_DOCUMENT"
        );

        allChunks.push({
          ...chunk,
          embedding: vector
        });
      }

      record.chunkCount = rawChunks.length;
    } catch (err) {
      record.processingState = "FAILED";
      record.reason =
        err instanceof Error ? err.message : "Gagal membuat embedding untuk dokumen.";
      record.chunkCount = 0;
    }
  }

  const publishedIndexed = extraction.processingRecords.filter(
    (r) => r.processingState === "INDEXED"
  ).length;
  const skippedDocs = extraction.processingRecords.filter(
    (r) => r.processingState === "SKIPPED_NON_PUBLISHED"
  ).length;
  const failedDocs = extraction.processingRecords.filter(
    (r) => r.processingState === "FAILED"
  ).length;

  const indexPayload: KnowledgeIndex = {
    schemaVersion: "1.0.0",
    institution: extraction.manifest.institution,
    generatedAt: new Date().toISOString(),
    embeddingModel: EMBEDDING_MODEL,
    embeddingDimensions: EMBEDDING_DIMENSIONS,
    embeddingProvider: provider,
    chunkSizeTokens: DEFAULT_CHUNK_SIZE_TOKENS,
    chunkOverlapTokens: DEFAULT_CHUNK_OVERLAP_TOKENS,
    totalManifestDocuments: extraction.manifest.documents.length,
    publishedDocumentsIndexed: publishedIndexed,
    skippedDocuments: skippedDocs,
    failedDocuments: failedDocs,
    totalChunks: allChunks.length,
    documents: extraction.processingRecords,
    chunks: allChunks
  };

  const outDir = path.resolve(workspaceRoot, "src/generated");
  await fs.mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, "kb-index.json");
  await fs.writeFile(outPath, JSON.stringify(indexPayload, null, 2), "utf-8");

  console.log("=== DINAS KETAPANG - BUILD KNOWLEDGE BASE ===");
  console.log(`Embedding Provider : ${provider} (${EMBEDDING_MODEL}, ${EMBEDDING_DIMENSIONS}d)`);
  console.log(`Dokumen Manifest   : ${indexPayload.totalManifestDocuments}`);
  console.log(`Terindeks (Pub)    : ${publishedIndexed}`);
  console.log(`Dilewati (Non-Pub) : ${skippedDocs}`);
  console.log(`Gagal              : ${failedDocs}`);
  console.log(`Total Chunks       : ${indexPayload.totalChunks}`);
  console.log(`Indeks disimpan ke : ${path.relative(workspaceRoot, outPath)}`);

  if (failedDocs > 0) {
    console.error("Dokumen gagal diproses:");
    for (const r of extraction.processingRecords) {
      if (r.processingState === "FAILED") {
        console.error(`  - ${r.docId}: ${r.reason}`);
      }
    }
  }
}

main().catch((err) => {
  console.error("Build Knowledge Base gagal:", err);
  process.exit(1);
});
