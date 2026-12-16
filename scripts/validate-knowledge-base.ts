import fs from "node:fs/promises";
import path from "node:path";
import { loadAndValidateManifest } from "@/scripts/extract-documents";
import type { KnowledgeIndex } from "@/types";

async function main() {
  const workspaceRoot = process.cwd();
  const errors: string[] = [];
  const warnings: string[] = [];

  const manifest = await loadAndValidateManifest(workspaceRoot);
  const seenIds = new Set<string>();

  for (const doc of manifest.documents) {
    if (seenIds.has(doc.docId)) {
      errors.push(`Duplikat docId ditemukan di manifest: ${doc.docId}`);
    }
    seenIds.add(doc.docId);

    const expectedPrefix =
      doc.accessMode === "INTERNAL" ? "knowledge-base/internal/" : "knowledge-base/public/";
    if (!doc.filePath.replace(/\\/g, "/").startsWith(expectedPrefix)) {
      errors.push(
        `[${doc.docId}] filePath '${doc.filePath}' tidak sesuai folder accessMode '${doc.accessMode}'.`
      );
    }

    const fullPath = path.resolve(workspaceRoot, doc.filePath);
    try {
      const stat = await fs.stat(fullPath);
      if (!stat.isFile() || stat.size === 0) {
        errors.push(`[${doc.docId}] File kosong atau bukan file reguler: ${doc.filePath}`);
      }
    } catch {
      errors.push(`[${doc.docId}] File tidak ditemukan: ${doc.filePath}`);
    }
  }

  const indexPath = path.resolve(workspaceRoot, "src/generated/kb-index.json");
  let indexExists = false;
  try {
    await fs.access(indexPath);
    indexExists = true;
  } catch {
    warnings.push(
      "src/generated/kb-index.json belum dibuat. Jalankan 'npm run kb:build' untuk menghasilkan indeks."
    );
  }

  if (indexExists) {
    const raw = await fs.readFile(indexPath, "utf-8");
    const index = JSON.parse(raw) as KnowledgeIndex;

    if (index.embeddingDimensions !== 768) {
      errors.push(`Dimensi embedding harus 768, ditemukan: ${index.embeddingDimensions}`);
    }

    if (index.chunks.length === 0) {
      errors.push("Indeks kb-index.json tidak memiliki chunk sama sekali.");
    }

    for (const chunk of index.chunks) {
      if (chunk.status !== "Published") {
        errors.push(`Chunk non-Published lolos ke indeks: ${chunk.chunkId} (${chunk.status})`);
      }
      if (!seenIds.has(chunk.docId)) {
        errors.push(`Chunk merujuk docId yang tidak ada di manifest: ${chunk.docId}`);
      }
      if (chunk.embedding.length !== index.embeddingDimensions) {
        errors.push(
          `Panjang vektor chunk ${chunk.chunkId} (${chunk.embedding.length}) tidak sama dengan ${index.embeddingDimensions}`
        );
      }
      if (!chunk.content || chunk.content.trim().length === 0) {
        errors.push(`Chunk ${chunk.chunkId} memiliki konten kosong.`);
      }
    }
  }

  console.log("=== DINAS KETAPANG - VALIDASI KNOWLEDGE BASE ===");
  console.log(`Dokumen Manifest : ${manifest.documents.length}`);
  console.log(`Indeks Terdeteksi: ${indexExists ? "Ya" : "Belum"}`);

  if (warnings.length > 0) {
    console.warn("Peringatan:");
    warnings.forEach((w) => console.warn(`  - ${w}`));
  }

  if (errors.length > 0) {
    console.error("Validasi GAGAL dengan kesalahan berikut:");
    errors.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }

  console.log("Validasi BERHASIL: seluruh metadata, file sumber, dan integritas indeks valid.");
}

main().catch((err) => {
  console.error("Validasi Knowledge Base error:", err);
  process.exit(1);
});
