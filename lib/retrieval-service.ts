import type { AccessMode, AuthSession, KnowledgeChunk, RetrievalMatch, SourceReference } from "@/types";
import { filterChunksByAccess } from "@/lib/access-control";

export const MAX_TOP_CHUNKS = 5;
export const MIN_SIMILARITY_THRESHOLD = 0.34;

const STOP_WORDS = new Set([
  "yang", "dan", "atau", "dari", "untuk", "pada", "dengan", "dalam", "adalah",
  "apa", "siapa", "kapan", "dimana", "bagaimana", "berapa", "apakah", "harus",
  "bisa", "dapat", "akan", "oleh", "jika", "bila", "hari", "besar", "cara",
  "saja", "tidak", "belum", "sudah", "lebih", "serta", "tentang", "kami", "kita"
]);

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function computeKeywordBoost(query: string, chunk: KnowledgeChunk): number {
  const qTerms = query
    .toLowerCase()
    .replace(/[^a-z0-9\-\/\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !STOP_WORDS.has(t));

  if (qTerms.length === 0) return 0;

  const haystack = `${chunk.title} ${chunk.documentNumber} ${chunk.section} ${chunk.content}`.toLowerCase();
  let matched = 0;
  for (const term of qTerms) {
    if (haystack.includes(term)) {
      matched += 1;
    }
  }
  return Math.min(0.2, (matched / qTerms.length) * 0.2);
}

export function retrieveTopChunks(params: {
  query: string;
  queryEmbedding: number[];
  chunks: KnowledgeChunk[];
  mode: AccessMode;
  session: AuthSession | null;
  topK?: number;
  minScore?: number;
}): RetrievalMatch[] {
  const {
    query,
    queryEmbedding,
    chunks,
    mode,
    session,
    topK = MAX_TOP_CHUNKS,
    minScore = MIN_SIMILARITY_THRESHOLD
  } = params;

  const allowedChunks = filterChunksByAccess(chunks, mode, session);

  const scored: RetrievalMatch[] = allowedChunks.map((chunk) => {
    const vecScore = cosineSimilarity(queryEmbedding, chunk.embedding);
    const lexicalBoost = computeKeywordBoost(query, chunk);
    const combinedScore = Math.min(1, vecScore + lexicalBoost);

    return {
      chunkId: chunk.chunkId,
      docId: chunk.docId,
      title: chunk.title,
      category: chunk.category,
      accessMode: chunk.accessMode,
      documentNumber: chunk.documentNumber,
      version: chunk.version,
      effectiveDate: chunk.effectiveDate,
      workUnit: chunk.workUnit,
      pageNumber: chunk.pageNumber,
      section: chunk.section,
      content: chunk.content,
      score: Number(combinedScore.toFixed(4))
    };
  });

  return scored
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(MAX_TOP_CHUNKS, topK));
}

export function toSourceReferences(matches: RetrievalMatch[]): SourceReference[] {
  return matches.map((m) => ({
    docId: m.docId,
    title: m.title,
    documentNumber: m.documentNumber,
    version: m.version,
    category: m.category,
    workUnit: m.workUnit,
    accessMode: m.accessMode,
    pageNumber: m.pageNumber,
    section: m.section,
    similarityScore: m.score,
    excerpt: m.content.slice(0, 260) + (m.content.length > 260 ? "..." : "")
  }));
}
