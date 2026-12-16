import "server-only";
import fs from "node:fs";
import path from "node:path";
import type {
  AuthSession,
  KnowledgeChunk,
  KnowledgeIndex,
  PublicDocumentMetadata
} from "@/types";
import { filterDocumentMetadataForUser, canViewInternalMetadata } from "@/lib/access-control";

const INDEX_PATH = path.resolve(process.cwd(), "src/generated/kb-index.json");

let cachedIndex: KnowledgeIndex | null = null;
let cachedMtimeMs = 0;

const EMPTY_INDEX: KnowledgeIndex = {
  schemaVersion: "1.0.0",
  institution: "DINAS KETAPANG (Dinas Ketahanan Pangan)",
  generatedAt: new Date(0).toISOString(),
  embeddingModel: "gemini-embedding-001",
  embeddingDimensions: 768,
  embeddingProvider: "local-fallback",
  chunkSizeTokens: 700,
  chunkOverlapTokens: 100,
  totalManifestDocuments: 0,
  publishedDocumentsIndexed: 0,
  skippedDocuments: 0,
  failedDocuments: 0,
  totalChunks: 0,
  documents: [],
  chunks: []
};

export function loadKnowledgeIndex(): KnowledgeIndex {
  try {
    if (!fs.existsSync(INDEX_PATH)) {
      return EMPTY_INDEX;
    }
    const stat = fs.statSync(INDEX_PATH);
    if (cachedIndex && cachedMtimeMs === stat.mtimeMs) {
      return cachedIndex;
    }
    const raw = fs.readFileSync(INDEX_PATH, "utf-8");
    const parsed = JSON.parse(raw) as KnowledgeIndex;
    cachedIndex = parsed;
    cachedMtimeMs = stat.mtimeMs;
    return parsed;
  } catch {
    return EMPTY_INDEX;
  }
}

export function clearKnowledgeIndexCache(): void {
  cachedIndex = null;
  cachedMtimeMs = 0;
}

export function getKnowledgeOverview(session: AuthSession | null) {
  const index = loadKnowledgeIndex();
  const visibleDocuments: PublicDocumentMetadata[] = filterDocumentMetadataForUser(
    index.documents.map((doc) => ({
      docId: doc.docId,
      title: doc.title,
      category: doc.category,
      accessMode: doc.accessMode,
      documentNumber: doc.documentNumber,
      version: doc.version,
      effectiveDate: doc.effectiveDate,
      status: doc.status,
      workUnit: doc.workUnit,
      format: doc.format,
      updatedAt: doc.updatedAt,
      processingState: doc.processingState,
      reason: doc.reason,
      chunkCount: doc.chunkCount,
      pageCount: doc.pageCount,
      usedOcr: doc.usedOcr,
      processedAt: doc.processedAt
    })),
    session
  );

  const visibleChunksCount = visibleDocuments.reduce((acc, d) => acc + d.chunkCount, 0);
  const publishedCount = visibleDocuments.filter((d) => d.status === "Published").length;
  const skippedCount = visibleDocuments.filter(
    (d) => d.processingState === "SKIPPED_NON_PUBLISHED"
  ).length;
  const failedCount = visibleDocuments.filter((d) => d.processingState === "FAILED").length;

  return {
    institution: index.institution,
    schemaVersion: index.schemaVersion,
    generatedAt: index.generatedAt,
    embeddingModel: index.embeddingModel,
    embeddingDimensions: index.embeddingDimensions,
    embeddingProvider: index.embeddingProvider,
    chunkSizeTokens: index.chunkSizeTokens,
    chunkOverlapTokens: index.chunkOverlapTokens,
    canSeeInternal: canViewInternalMetadata(session),
    summary: {
      totalDocuments: visibleDocuments.length,
      publishedDocumentsIndexed: publishedCount,
      skippedDocuments: skippedCount,
      failedDocuments: failedCount,
      totalChunks: visibleChunksCount
    },
    documents: visibleDocuments
  };
}

export function getDocumentDetailForUser(
  docId: string,
  session: AuthSession | null
): {
  document: PublicDocumentMetadata;
  chunks: Array<Omit<KnowledgeChunk, "embedding">>;
} | null {
  const index = loadKnowledgeIndex();
  const doc = index.documents.find((d) => d.docId === docId);
  if (!doc) return null;

  if (doc.accessMode === "INTERNAL" && !canViewInternalMetadata(session)) {
    return null;
  }

  const chunks = index.chunks
    .filter((c) => c.docId === docId)
    .map((c) => ({
      chunkId: c.chunkId,
      docId: c.docId,
      title: c.title,
      category: c.category,
      accessMode: c.accessMode,
      documentNumber: c.documentNumber,
      version: c.version,
      effectiveDate: c.effectiveDate,
      status: c.status,
      workUnit: c.workUnit,
      pageNumber: c.pageNumber,
      section: c.section,
      chunkIndex: c.chunkIndex,
      tokenEstimate: c.tokenEstimate,
      content: c.content
    }));

  return {
    document: {
      docId: doc.docId,
      title: doc.title,
      category: doc.category,
      accessMode: doc.accessMode,
      documentNumber: doc.documentNumber,
      version: doc.version,
      effectiveDate: doc.effectiveDate,
      status: doc.status,
      workUnit: doc.workUnit,
      format: doc.format,
      updatedAt: doc.updatedAt,
      processingState: doc.processingState,
      reason: doc.reason,
      chunkCount: doc.chunkCount,
      pageCount: doc.pageCount,
      usedOcr: doc.usedOcr,
      processedAt: doc.processedAt
    },
    chunks
  };
}
