import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chunkDocumentSegments, estimateTokens } from "@/lib/chunking-service";
import { computeLocalFallbackEmbedding } from "@/lib/embedding-service";
import { cosineSimilarity, retrieveTopChunks } from "@/lib/retrieval-service";
import { filterChunksByAccess, resolveAllowedModesForUser } from "@/lib/access-control";
import { createSessionToken, verifySessionToken, authenticateCredentials } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { chatRequestSchema, loginRequestSchema } from "@/lib/validation";
import type { AuthSession, KnowledgeChunk, KnowledgeIndex, ManifestDocumentEntry } from "@/types";

const SAMPLE_ASN_SESSION: AuthSession = {
  username: "asn.ketapang",
  role: "ASN",
  displayName: "ASN Dinas Ketapang",
  expiresAt: Date.now() + 60_000
};

test("1. Chunking mempertahankan struktur, metadata, dan batas token (~700/100)", () => {
  const entry: ManifestDocumentEntry = {
    docId: "TEST-001",
    title: "Dokumen Uji",
    category: "Regulasi",
    accessMode: "PUBLIC",
    documentNumber: "TEST/01/2026",
    version: "1.0",
    effectiveDate: "2026-01-01",
    status: "Published",
    workUnit: "Sekretariat",
    filePath: "knowledge-base/public/faq/faq-pelayanan-publik-ketapang.md",
    format: "md",
    updatedAt: "2026-12-01T00:00:00Z"
  };

  const longParagraph = Array.from({ length: 650 }, (_, i) => `kata${i}`).join(" ");
  const chunks = chunkDocumentSegments(entry, [
    { pageNumber: 2, section: "Pasal 5", content: longParagraph }
  ]);

  assert.ok(chunks.length >= 2, "Teks panjang harus dipecah menjadi minimal 2 chunk");
  assert.equal(chunks[0].pageNumber, 2);
  assert.equal(chunks[0].section, "Pasal 5");
  assert.equal(chunks[0].version, "1.0");
  assert.ok(estimateTokens(chunks[0].content) <= 800);
});

test("2. Access control memblokir mode INTERNAL untuk publik dan mengizinkan ASN", () => {
  const guestResult = resolveAllowedModesForUser("INTERNAL", null);
  assert.equal(guestResult.allowed, false);
  assert.equal(guestResult.effectiveMode, "PUBLIC");

  const asnResult = resolveAllowedModesForUser("INTERNAL", SAMPLE_ASN_SESSION);
  assert.equal(asnResult.allowed, true);
  assert.equal(asnResult.effectiveMode, "INTERNAL");
});

test("3. Filter akses & status mengecualikan INTERNAL dari PUBLIC dan mengecualikan Draft/Archived", () => {
  const baseVec = computeLocalFallbackEmbedding("pengawasan keamanan pangan segar di pasar");
  const chunks: KnowledgeChunk[] = [
    {
      chunkId: "C1",
      docId: "PUB-1",
      title: "Layanan Publik PSAT",
      category: "Pelayanan",
      accessMode: "PUBLIC",
      documentNumber: "SK/01",
      version: "2.1",
      effectiveDate: "2026-01-01",
      status: "Published",
      workUnit: "Keamanan Pangan",
      pageNumber: 1,
      section: "Bagian 1",
      chunkIndex: 0,
      tokenEstimate: 50,
      content: "Layanan registrasi PSAT-PDUK gratis tanpa biaya.",
      embedding: baseVec
    },
    {
      chunkId: "C2",
      docId: "INT-1",
      title: "Juknis Pengawasan Pasar",
      category: "Regulasi Internal",
      accessMode: "INTERNAL",
      documentNumber: "JUKNIS/02",
      version: "1.3",
      effectiveDate: "2026-01-01",
      status: "Published",
      workUnit: "Tim Pengawas",
      pageNumber: 1,
      section: "Pasal 4",
      chunkIndex: 0,
      tokenEstimate: 50,
      content: "Pengawasan keamanan pangan segar di pasar oleh ASN dengan rapid test.",
      embedding: baseVec
    },
    {
      chunkId: "C3",
      docId: "PUB-DRAFT",
      title: "Draft Layanan Baru",
      category: "Pelayanan",
      accessMode: "PUBLIC",
      documentNumber: "DRAFT/03",
      version: "0.1",
      effectiveDate: "2027-01-01",
      status: "Draft",
      workUnit: "Sekretariat",
      pageNumber: 1,
      section: "Bagian 1",
      chunkIndex: 0,
      tokenEstimate: 40,
      content: "Pengawasan keamanan pangan segar di pasar (masih draft).",
      embedding: baseVec
    }
  ];

  const publicOnly = filterChunksByAccess(chunks, "PUBLIC", null);
  assert.equal(publicOnly.length, 1);
  assert.equal(publicOnly[0].docId, "PUB-1");

  const internalAllowed = filterChunksByAccess(chunks, "INTERNAL", SAMPLE_ASN_SESSION);
  assert.equal(internalAllowed.length, 2);
  assert.ok(!internalAllowed.some((c) => c.status !== "Published"));
});

test("4. Retrieval cosine similarity mengembalikan maksimal 5 chunk & menangani dokumen tidak ditemukan", () => {
  const indexPath = path.resolve(process.cwd(), "src/generated/kb-index.json");
  assert.ok(fs.existsSync(indexPath), "kb-index.json harus sudah dihasilkan sebelum test");

  const index = JSON.parse(fs.readFileSync(indexPath, "utf-8")) as KnowledgeIndex;
  assert.equal(index.embeddingDimensions, 768);
  assert.ok(index.chunks.length > 0);

  const query = "persyaratan dan biaya registrasi PSAT-PDUK";
  const qVec = computeLocalFallbackEmbedding(query, 768);
  const matches = retrieveTopChunks({
    query,
    queryEmbedding: qVec,
    chunks: index.chunks,
    mode: "PUBLIC",
    session: null
  });

  assert.ok(matches.length >= 1 && matches.length <= 5);
  assert.ok(matches.every((m) => m.accessMode === "PUBLIC"));
  assert.equal(matches[0].docId, "PUB-PLY-001");

  // Query tidak relevan sama sekali harus kosong (dokumen tidak ditemukan)
  const unrelatedQuery = "resep kue bolu pandan kukus spesial hari raya";
  const unrelatedMatches = retrieveTopChunks({
    query: unrelatedQuery,
    queryEmbedding: computeLocalFallbackEmbedding(unrelatedQuery, 768),
    chunks: index.chunks,
    mode: "PUBLIC",
    session: null
  });
  assert.equal(unrelatedMatches.length, 0);
});

test("5. Cosine similarity simetris dan ternormalisasi", () => {
  const v = [0.6, 0.8, 0];
  assert.ok(Math.abs(cosineSimilarity(v, v) - 1) < 1e-6);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test("6. Autentikasi, token HMAC, validasi input, dan rate limiter bekerja aman", () => {
  const invalidUser = authenticateCredentials("wrong", "wrongpass");
  assert.equal(invalidUser, null);

  const validUser = authenticateCredentials("asn.ketapang", "ChangeMeASN!2026");
  assert.ok(validUser);
  assert.equal(validUser.role, "ASN");

  const { token } = createSessionToken(validUser);
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.username, "asn.ketapang");

  // Token yang dimodifikasi harus ditolak
  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifySessionToken(tampered), null);

  // Validasi input Zod
  assert.equal(chatRequestSchema.safeParse({ question: "hi", mode: "PUBLIC" }).success, false);
  assert.equal(
    chatRequestSchema.safeParse({ question: "Apa syarat PSAT?", mode: "PUBLIC" }).success,
    true
  );
  assert.equal(
    loginRequestSchema.safeParse({ username: "a", password: "123" }).success,
    false
  );

  // Rate limiter
  const key = `test-ip-${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, false);
});
