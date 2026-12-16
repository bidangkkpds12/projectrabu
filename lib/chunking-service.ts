import type { KnowledgeChunk, ManifestDocumentEntry, ParsedSegment } from "@/types";

export const DEFAULT_CHUNK_SIZE_TOKENS = 700;
export const DEFAULT_CHUNK_OVERLAP_TOKENS = 100;

/**
 * Estimasi jumlah token untuk teks Bahasa Indonesia/Inggris.
 * Rata-rata 1 kata ~ 1.35 token.
 */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const words = trimmed.split(/\s+/).filter(Boolean);
  return Math.max(1, Math.ceil(words.length * 1.35));
}

function splitLongTextByWordBoundary(
  text: string,
  maxTokens: number,
  overlapTokens: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const maxWords = Math.max(30, Math.floor(maxTokens / 1.35));
  const overlapWords = Math.min(
    Math.floor(maxWords / 3),
    Math.max(0, Math.floor(overlapTokens / 1.35))
  );

  if (words.length <= maxWords) {
    return [words.join(" ")];
  }

  const parts: string[] = [];
  let start = 0;

  while (start < words.length) {
    const end = Math.min(words.length, start + maxWords);
    parts.push(words.slice(start, end).join(" "));
    if (end >= words.length) break;
    start = Math.max(start + 1, end - overlapWords);
  }

  return parts;
}

function extractTailOverlap(text: string, overlapTokens: number): string {
  if (overlapTokens <= 0) return "";
  const words = text.trim().split(/\s+/).filter(Boolean);
  const overlapWords = Math.max(0, Math.floor(overlapTokens / 1.35));
  if (words.length <= overlapWords) return text.trim();
  return words.slice(words.length - overlapWords).join(" ");
}

export function chunkDocumentSegments(
  entry: ManifestDocumentEntry,
  segments: ParsedSegment[],
  chunkSizeTokens = DEFAULT_CHUNK_SIZE_TOKENS,
  overlapTokens = DEFAULT_CHUNK_OVERLAP_TOKENS
): Omit<KnowledgeChunk, "embedding">[] {
  const chunks: Omit<KnowledgeChunk, "embedding">[] = [];
  let chunkIndex = 0;

  let activeContent = "";
  let activePage = segments[0]?.pageNumber ?? 1;
  let activeSection = segments[0]?.section ?? "Bagian Umum";

  const pushChunk = (content: string, pageNumber: number, section: string) => {
    const cleaned = content.trim();
    if (!cleaned) return;

    chunks.push({
      chunkId: `${entry.docId}-C${String(chunkIndex + 1).padStart(3, "0")}`,
      docId: entry.docId,
      title: entry.title,
      category: entry.category,
      accessMode: entry.accessMode,
      documentNumber: entry.documentNumber,
      version: entry.version,
      effectiveDate: entry.effectiveDate,
      status: entry.status,
      workUnit: entry.workUnit,
      pageNumber,
      section,
      chunkIndex,
      tokenEstimate: estimateTokens(cleaned),
      content: cleaned
    });
    chunkIndex += 1;
  };

  for (const segment of segments) {
    const segTokens = estimateTokens(segment.content);

    // Jika segmen tunggal lebih besar dari batas chunk, flush buffer dulu lalu pecah segmen
    if (segTokens > chunkSizeTokens) {
      if (activeContent.trim()) {
        pushChunk(activeContent, activePage, activeSection);
        const overlap = extractTailOverlap(activeContent, overlapTokens);
        activeContent = overlap;
      }

      const subParts = splitLongTextByWordBoundary(
        segment.content,
        chunkSizeTokens,
        overlapTokens
      );
      for (const part of subParts) {
        const prefixed = activeContent ? `${activeContent}\n\n${part}` : part;
        if (estimateTokens(prefixed) > chunkSizeTokens * 1.15 && activeContent) {
          pushChunk(part, segment.pageNumber, segment.section);
        } else {
          pushChunk(prefixed, segment.pageNumber, segment.section);
        }
        activeContent = extractTailOverlap(part, overlapTokens);
      }
      activePage = segment.pageNumber;
      activeSection = segment.section;
      continue;
    }

    const candidate = activeContent
      ? `${activeContent}\n\n${segment.content}`
      : segment.content;

    if (estimateTokens(candidate) <= chunkSizeTokens) {
      if (!activeContent) {
        activePage = segment.pageNumber;
        activeSection = segment.section;
      } else if (activeSection !== segment.section && !activeSection.includes(segment.section)) {
        activeSection = `${activeSection} / ${segment.section}`;
      }
      activeContent = candidate;
    } else {
      pushChunk(activeContent, activePage, activeSection);
      const overlap = extractTailOverlap(activeContent, overlapTokens);
      activePage = segment.pageNumber;
      activeSection = segment.section;
      activeContent = overlap ? `${overlap}\n\n${segment.content}` : segment.content;
    }
  }

  if (activeContent.trim()) {
    pushChunk(activeContent, activePage, activeSection);
  }

  return chunks;
}
