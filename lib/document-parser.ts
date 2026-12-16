import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ManifestDocumentEntry, ParsedSegment } from "@/types";

const execFileAsync = promisify(execFile);

export interface DocumentParseResult {
  segments: ParsedSegment[];
  pageCount: number;
  usedOcr: boolean;
  rawCharCount: number;
  cleanedCharCount: number;
  warnings: string[];
}

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitMarkdownIntoSegments(text: string): { segments: ParsedSegment[]; pageCount: number } {
  const lines = text.split("\n");
  const segments: ParsedSegment[] = [];

  let currentPage = 1;
  let maxPage = 1;
  let currentSection = "Bagian Umum";
  let buffer: string[] = [];

  const flushBuffer = () => {
    const joined = cleanExtractedText(buffer.join("\n"));
    if (joined.length > 0) {
      segments.push({
        pageNumber: currentPage,
        section: currentSection,
        content: joined
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const pageMatch = line.match(/<!--\s*page:\s*(\d+)\s*-->/i);
    if (pageMatch) {
      flushBuffer();
      currentPage = Math.max(1, Number.parseInt(pageMatch[1], 10));
      if (currentPage > maxPage) maxPage = currentPage;
      continue;
    }

    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    const plainSectionMatch = line.match(/^(BAGIAN\s+\d+[^:\n]*:?.+|Pasal\s+\d+[^\n]*|BAB\s+[IVXLC]+[^\n]*)$/i);

    if (headingMatch) {
      flushBuffer();
      currentSection = headingMatch[1].trim();
      buffer.push(line);
      continue;
    }

    if (plainSectionMatch) {
      flushBuffer();
      currentSection = plainSectionMatch[1].trim();
      buffer.push(line);
      continue;
    }

    buffer.push(line);
  }

  flushBuffer();

  if (segments.length === 0 && text.trim().length > 0) {
    segments.push({
      pageNumber: 1,
      section: "Bagian Umum",
      content: cleanExtractedText(text)
    });
  }

  return { segments, pageCount: maxPage };
}

async function runOfflineOcrForPdf(
  absolutePath: string,
  ocrLanguage: string,
  warnings: string[]
): Promise<ParsedSegment[]> {
  const dir = path.dirname(absolutePath);
  const baseName = path.basename(absolutePath, path.extname(absolutePath));
  const candidates: string[] = [];

  // 1. Cek sidecar image hasil scan (misal: namafile-page-1.png / .jpg)
  const dirEntries = await fs.readdir(dir);
  for (const entry of dirEntries) {
    if (
      entry.toLowerCase().startsWith(baseName.toLowerCase()) &&
      /\.(png|jpg|jpeg|tif|tiff|bmp)$/i.test(entry)
    ) {
      candidates.push(path.join(dir, entry));
    }
  }

  // 2. Jika tidak ada sidecar image, coba rasterize via pdftoppm (Poppler) jika terpasang lokal
  let tempDir: string | null = null;
  if (candidates.length === 0) {
    try {
      tempDir = await fs.mkdtemp(path.join(dir, `.ocr-${baseName}-`));
      const prefix = path.join(tempDir, "page");
      await execFileAsync("pdftoppm", ["-png", "-r", "200", absolutePath, prefix]);
      const generated = (await fs.readdir(tempDir))
        .filter((f) => f.endsWith(".png"))
        .sort();
      for (const f of generated) {
        candidates.push(path.join(tempDir, f));
      }
    } catch {
      warnings.push(
        `OCR offline membutuhkan gambar sidecar (${baseName}-page-*.png) atau utility 'pdftoppm' (Poppler) pada sistem lokal untuk meraster PDF scan.`
      );
    }
  }

  if (candidates.length === 0) {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
    return [];
  }

  try {
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker(ocrLanguage || "ind+eng");
    const segments: ParsedSegment[] = [];

    try {
      for (let idx = 0; idx < candidates.length; idx++) {
        const imgPath = candidates[idx];
        const result = await worker.recognize(imgPath);
        const text = cleanExtractedText(result.data.text || "");
        if (text.length > 0) {
          segments.push({
            pageNumber: idx + 1,
            section: `Halaman OCR ${idx + 1}`,
            content: text
          });
        }
      }
    } finally {
      await worker.terminate();
    }

    return segments;
  } catch (err) {
    warnings.push(
      `OCR gagal dijalankan: ${err instanceof Error ? err.message : "kesalahan tidak diketahui"}`
    );
    return [];
  } finally {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

export async function parseDocumentFile(
  entry: ManifestDocumentEntry,
  workspaceRoot: string
): Promise<DocumentParseResult> {
  const absolutePath = path.resolve(workspaceRoot, entry.filePath);
  const warnings: string[] = [];

  if (entry.format === "md" || entry.format === "txt") {
    const raw = await fs.readFile(absolutePath, "utf-8");
    const cleaned = cleanExtractedText(raw);
    const { segments, pageCount } = splitMarkdownIntoSegments(cleaned);
    return {
      segments,
      pageCount,
      usedOcr: false,
      rawCharCount: raw.length,
      cleanedCharCount: cleaned.length,
      warnings
    };
  }

  if (entry.format === "pdf") {
    const pdfBuffer = await fs.readFile(absolutePath);
    const pdfParseModule = await import("pdf-parse");
    const pdfParse = pdfParseModule.default;
    const parsed = await pdfParse(pdfBuffer);
    const rawText = parsed.text || "";
    const cleaned = cleanExtractedText(rawText);
    const pageCount = Math.max(1, parsed.numpages || 1);

    if (cleaned.length >= 40) {
      const pageChunks = rawText.split("\f");
      const segments: ParsedSegment[] = [];
      for (let i = 0; i < pageChunks.length; i++) {
        const pageText = cleanExtractedText(pageChunks[i]);
        if (!pageText) continue;
        const split = splitMarkdownIntoSegments(pageText);
        for (const seg of split.segments) {
          segments.push({
            pageNumber: i + 1,
            section: seg.section === "Bagian Umum" ? `Halaman ${i + 1}` : seg.section,
            content: seg.content
          });
        }
      }
      return {
        segments:
          segments.length > 0
            ? segments
            : [{ pageNumber: 1, section: "Halaman 1", content: cleaned }],
        pageCount,
        usedOcr: false,
        rawCharCount: rawText.length,
        cleanedCharCount: cleaned.length,
        warnings
      };
    }

    if (entry.requiresOcr) {
      const ocrSegments = await runOfflineOcrForPdf(
        absolutePath,
        entry.ocrLanguage || "ind",
        warnings
      );
      const ocrChars = ocrSegments.reduce((acc, s) => acc + s.content.length, 0);
      return {
        segments: ocrSegments,
        pageCount: Math.max(pageCount, ocrSegments.length || 1),
        usedOcr: ocrSegments.length > 0,
        rawCharCount: rawText.length,
        cleanedCharCount: ocrChars,
        warnings
      };
    }

    warnings.push("Teks PDF terlalu sedikit atau hasil scan; tandai requiresOcr: true untuk OCR offline.");
    return {
      segments: [],
      pageCount,
      usedOcr: false,
      rawCharCount: rawText.length,
      cleanedCharCount: 0,
      warnings
    };
  }

  if (entry.format === "docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ path: absolutePath });
    const raw = result.value || "";
    const cleaned = cleanExtractedText(raw);
    const { segments, pageCount } = splitMarkdownIntoSegments(cleaned);
    for (const msg of result.messages || []) {
      warnings.push(msg.message);
    }
    return {
      segments,
      pageCount,
      usedOcr: false,
      rawCharCount: raw.length,
      cleanedCharCount: cleaned.length,
      warnings
    };
  }

  if (entry.format === "xlsx") {
    const xlsxModule = await import("xlsx");
    const XLSX: typeof xlsxModule =
      (xlsxModule as unknown as { default?: typeof xlsxModule }).default ?? xlsxModule;
    const workbook = XLSX.readFile(absolutePath);
    const segments: ParsedSegment[] = [];
    let rawCharCount = 0;

    workbook.SheetNames.forEach((sheetName, idx) => {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) return;
      const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: "" });
      const nonEmptyRows = rows.filter((row) =>
        row.some((cell) => String(cell ?? "").trim().length > 0)
      );
      if (nonEmptyRows.length === 0) return;

      const lines = nonEmptyRows.map((row) =>
        row.map((cell) => String(cell ?? "").trim()).join(" | ")
      );
      const rawSheet = lines.join("\n");
      rawCharCount += rawSheet.length;
      const cleanedSheet = cleanExtractedText(rawSheet);

      if (cleanedSheet.length > 0) {
        segments.push({
          pageNumber: idx + 1,
          section: `Sheet: ${sheetName}`,
          content: `Sheet ${sheetName}:\n${cleanedSheet}`
        });
      }
    });

    const cleanedCharCount = segments.reduce((acc, s) => acc + s.content.length, 0);
    return {
      segments,
      pageCount: Math.max(1, workbook.SheetNames.length),
      usedOcr: false,
      rawCharCount,
      cleanedCharCount,
      warnings
    };
  }

  throw new Error(`Format dokumen tidak didukung: ${String(entry.format)}`);
}
