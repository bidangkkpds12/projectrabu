import { GoogleGenAI } from "@google/genai";

export const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = Number.parseInt(
  process.env.GEMINI_EMBEDDING_DIM || "768",
  10
);

export class EmbeddingServiceError extends Error {
  constructor(message: string, public readonly statusCode = 500) {
    super(message);
    this.name = "EmbeddingServiceError";
  }
}

function normalizeVector(vec: number[]): number[] {
  let sumSq = 0;
  for (const val of vec) {
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vec;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

/**
 * Deterministic local fallback embedding (768 dimensi) berbasis feature hashing n-gram.
 * Hanya digunakan saat mode offline tanpa GEMINI_API_KEY (testing/pengembangan lokal),
 * dan ditandai secara transparan pada metadata indeks.
 */
export function computeLocalFallbackEmbedding(
  text: string,
  dimensions = EMBEDDING_DIMENSIONS
): number[] {
  const vec = new Array<number>(dimensions).fill(0);
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return vec;

  const tokens = normalized.split(" ");
  const features: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    features.push(`w:${token}`);
    if (i + 1 < tokens.length) {
      features.push(`b:${token}_${tokens[i + 1]}`);
    }
    for (let j = 0; j <= token.length - 3; j++) {
      features.push(`c:${token.slice(j, j + 3)}`);
    }
  }

  for (const feat of features) {
    let hash = 2166136261;
    for (let i = 0; i < feat.length; i++) {
      hash ^= feat.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const idx = Math.abs(hash) % dimensions;
    const sign = (hash & 1) === 0 ? 1 : -1;
    vec[idx] += sign;
  }

  return normalizeVector(vec);
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== "your_gemini_api_key_here");
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new EmbeddingServiceError(
      "GEMINI_API_KEY belum dikonfigurasi pada server.",
      503
    );
  }
  return new GoogleGenAI({ apiKey });
}

export async function generateGeminiEmbedding(
  text: string,
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_QUERY"
): Promise<number[]> {
  const cleaned = text.trim();
  if (!cleaned) {
    throw new EmbeddingServiceError("Teks untuk embedding tidak boleh kosong.", 400);
  }

  const ai = createGeminiClient();

  try {
    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: cleaned,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        taskType
      }
    });

    const values = response.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new EmbeddingServiceError("Respons embedding Gemini kosong.", 502);
    }

    return normalizeVector(values);
  } catch (err) {
    if (err instanceof EmbeddingServiceError) throw err;
    const msg = err instanceof Error ? err.message : "Kesalahan Gemini Embedding API";
    throw new EmbeddingServiceError(`Gagal menghasilkan embedding: ${msg}`, 502);
  }
}

export async function generateEmbeddingWithMode(
  text: string,
  preferredProvider: "gemini" | "local-fallback",
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_QUERY"
): Promise<{ vector: number[]; provider: "gemini" | "local-fallback" }> {
  if (preferredProvider === "local-fallback") {
    return {
      vector: computeLocalFallbackEmbedding(text, EMBEDDING_DIMENSIONS),
      provider: "local-fallback"
    };
  }

  const vector = await generateGeminiEmbedding(text, taskType);
  return { vector, provider: "gemini" };
}
