import fs from "node:fs/promises";
import path from "node:path";
import { manifestSchema } from "@/lib/validation";
import { parseDocumentFile } from "@/lib/document-parser";
import type {
  DocumentProcessingRecord,
  ExtractedDocument,
  KnowledgeManifest,
  ManifestDocumentEntry
} from "@/types";

export interface ExtractionPipelineOutput {
  manifest: KnowledgeManifest;
  extractedDocuments: ExtractedDocument[];
  processingRecords: DocumentProcessingRecord[];
  warnings: string[];
}

export async function loadAndValidateManifest(
  workspaceRoot: string
): Promise<KnowledgeManifest> {
  const manifestPath = path.resolve(workspaceRoot, "knowledge-base/manifest.json");
  const raw = await fs.readFile(manifestPath, "utf-8");
  const json = JSON.parse(raw);
  return manifestSchema.parse(json) as KnowledgeManifest;
}

export async function runExtractionPipeline(
  workspaceRoot = process.cwd(),
  options?: { excludeInternal?: boolean }
): Promise<ExtractionPipelineOutput> {
  const manifest = await loadAndValidateManifest(workspaceRoot);
  const extractedDocuments: ExtractedDocument[] = [];
  const processingRecords: DocumentProcessingRecord[] = [];
  const warnings: string[] = [];

  for (const entry of manifest.documents) {
    if (options?.excludeInternal && entry.accessMode === "INTERNAL") {
      processingRecords.push(buildRecord(entry, "SKIPPED_NON_PUBLISHED", {
        reason: "Dikecualikan oleh mode PUBLIC_ONLY_DEPLOYMENT.",
        chunkCount: 0,
        pageCount: 0,
        usedOcr: false
      }));
      continue;
    }

    if (entry.status !== "Published") {
      processingRecords.push(
        buildRecord(entry, "SKIPPED_NON_PUBLISHED", {
          reason: `Status dokumen adalah '${entry.status}' (hanya status 'Published' yang diindeks).`,
          chunkCount: 0,
          pageCount: 0,
          usedOcr: false
        })
      );
      continue;
    }

    try {
      const parsed = await parseDocumentFile(entry, workspaceRoot);
      for (const w of parsed.warnings) {
        warnings.push(`[${entry.docId}] ${w}`);
      }

      if (parsed.segments.length === 0 || parsed.cleanedCharCount === 0) {
        processingRecords.push(
          buildRecord(entry, "FAILED", {
            reason:
              parsed.warnings.join(" ") ||
              "Teks hasil ekstraksi kosong setelah proses pembersihan.",
            chunkCount: 0,
            pageCount: parsed.pageCount,
            usedOcr: parsed.usedOcr
          })
        );
        continue;
      }

      const extracted: ExtractedDocument = {
        docId: entry.docId,
        title: entry.title,
        category: entry.category,
        accessMode: entry.accessMode,
        documentNumber: entry.documentNumber,
        version: entry.version,
        effectiveDate: entry.effectiveDate,
        status: entry.status,
        workUnit: entry.workUnit,
        filePath: entry.filePath,
        format: entry.format,
        updatedAt: entry.updatedAt,
        usedOcr: parsed.usedOcr,
        pageCount: parsed.pageCount,
        segments: parsed.segments,
        rawCharCount: parsed.rawCharCount,
        cleanedCharCount: parsed.cleanedCharCount,
        extractedAt: new Date().toISOString()
      };

      extractedDocuments.push(extracted);
      processingRecords.push(
        buildRecord(entry, "INDEXED", {
          chunkCount: 0,
          pageCount: parsed.pageCount,
          usedOcr: parsed.usedOcr
        })
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Kesalahan ekstraksi tidak diketahui";
      processingRecords.push(
        buildRecord(entry, "FAILED", {
          reason,
          chunkCount: 0,
          pageCount: 0,
          usedOcr: false
        })
      );
    }
  }

  return { manifest, extractedDocuments, processingRecords, warnings };
}

function buildRecord(
  entry: ManifestDocumentEntry,
  processingState: DocumentProcessingRecord["processingState"],
  extra: {
    reason?: string;
    chunkCount: number;
    pageCount: number;
    usedOcr: boolean;
  }
): DocumentProcessingRecord {
  return {
    docId: entry.docId,
    title: entry.title,
    category: entry.category,
    accessMode: entry.accessMode,
    documentNumber: entry.documentNumber,
    version: entry.version,
    effectiveDate: entry.effectiveDate,
    status: entry.status,
    workUnit: entry.workUnit,
    format: entry.format,
    filePath: entry.filePath,
    updatedAt: entry.updatedAt,
    processingState,
    reason: extra.reason,
    chunkCount: extra.chunkCount,
    pageCount: extra.pageCount,
    usedOcr: extra.usedOcr,
    processedAt: new Date().toISOString()
  };
}

async function main() {
  const workspaceRoot = process.cwd();
  const output = await runExtractionPipeline(workspaceRoot, {
    excludeInternal: process.env.PUBLIC_ONLY_DEPLOYMENT === "true"
  });

  const outDir = path.resolve(workspaceRoot, "src/generated");
  await fs.mkdir(outDir, { recursive: true });
  const outFile = path.join(outDir, "extracted-documents.json");

  await fs.writeFile(
    outFile,
    JSON.stringify(
      {
        extractedAt: new Date().toISOString(),
        institution: output.manifest.institution,
        extractedDocuments: output.extractedDocuments,
        processingRecords: output.processingRecords,
        warnings: output.warnings
      },
      null,
      2
    ),
    "utf-8"
  );

  const failed = output.processingRecords.filter((r) => r.processingState === "FAILED");
  const skipped = output.processingRecords.filter(
    (r) => r.processingState === "SKIPPED_NON_PUBLISHED"
  );

  console.log("=== DINAS KETAPANG - EKSTRAKSI DOKUMEN ===");
  console.log(`Total manifest : ${output.manifest.documents.length}`);
  console.log(`Diekstrak      : ${output.extractedDocuments.length}`);
  console.log(`Dilewati       : ${skipped.length}`);
  console.log(`Gagal          : ${failed.length}`);
  if (output.warnings.length > 0) {
    console.warn("Peringatan:");
    output.warnings.forEach((w) => console.warn(`  - ${w}`));
  }
  if (failed.length > 0) {
    console.error("Dokumen gagal diproses:");
    failed.forEach((f) => console.error(`  - ${f.docId}: ${f.reason}`));
  }
  console.log(`Output disimpan ke: ${path.relative(workspaceRoot, outFile)}`);
}

const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] &&
  process.argv[1].endsWith("extract-documents.ts");

if (isDirectRun) {
  main().catch((err) => {
    console.error("Ekstraksi dokumen gagal:", err);
    process.exit(1);
  });
}
