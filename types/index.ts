export type AccessMode = "PUBLIC" | "INTERNAL";

export type DocumentStatus = "Published" | "Draft" | "Archived" | "Review";

export type SupportedFormat = "md" | "txt" | "pdf" | "docx" | "xlsx";

export type UserRole = "GUEST" | "ASN" | "ADMIN";

export interface ManifestDocumentEntry {
  docId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  workUnit: string;
  filePath: string;
  format: SupportedFormat;
  requiresOcr?: boolean;
  ocrLanguage?: string;
  tags?: string[];
  summary?: string;
  updatedAt: string;
}

export interface KnowledgeManifest {
  manifestVersion: string;
  institution: string;
  updatedAt: string;
  documents: ManifestDocumentEntry[];
}

export interface ParsedSegment {
  pageNumber: number;
  section: string;
  content: string;
}

export interface ExtractedDocument {
  docId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  workUnit: string;
  filePath: string;
  format: SupportedFormat;
  updatedAt: string;
  usedOcr: boolean;
  pageCount: number;
  segments: ParsedSegment[];
  rawCharCount: number;
  cleanedCharCount: number;
  extractedAt: string;
}

export interface KnowledgeChunk {
  chunkId: string;
  docId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  workUnit: string;
  pageNumber: number;
  section: string;
  chunkIndex: number;
  tokenEstimate: number;
  content: string;
  embedding: number[];
}

export interface DocumentProcessingRecord {
  docId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  workUnit: string;
  format: SupportedFormat;
  filePath: string;
  updatedAt: string;
  processingState: "INDEXED" | "SKIPPED_NON_PUBLISHED" | "FAILED";
  reason?: string;
  chunkCount: number;
  pageCount: number;
  usedOcr: boolean;
  processedAt: string;
}

export interface KnowledgeIndex {
  schemaVersion: string;
  institution: string;
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingProvider: "gemini" | "local-fallback";
  chunkSizeTokens: number;
  chunkOverlapTokens: number;
  totalManifestDocuments: number;
  publishedDocumentsIndexed: number;
  skippedDocuments: number;
  failedDocuments: number;
  totalChunks: number;
  documents: DocumentProcessingRecord[];
  chunks: KnowledgeChunk[];
}

export interface PublicDocumentMetadata {
  docId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  workUnit: string;
  format: SupportedFormat;
  updatedAt: string;
  processingState: "INDEXED" | "SKIPPED_NON_PUBLISHED" | "FAILED";
  reason?: string;
  chunkCount: number;
  pageCount: number;
  usedOcr: boolean;
  processedAt: string;
}

export interface RetrievalMatch {
  chunkId: string;
  docId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  workUnit: string;
  pageNumber: number;
  section: string;
  content: string;
  score: number;
}

export interface SourceReference {
  docId: string;
  title: string;
  documentNumber: string;
  version: string;
  category: string;
  workUnit: string;
  accessMode: AccessMode;
  pageNumber: number;
  section: string;
  similarityScore: number;
  excerpt: string;
}

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequestPayload {
  question: string;
  mode: AccessMode;
  history?: ChatHistoryTurn[];
}

export interface ChatResponsePayload {
  answer: string;
  mode: AccessMode;
  sources: SourceReference[];
  foundRelevantSources: boolean;
  modelUsed: string;
  retrievedCount: number;
  disclaimer: string;
}

export interface AuthSession {
  username: string;
  role: UserRole;
  displayName: string;
  expiresAt: number;
}
