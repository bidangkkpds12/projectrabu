import { z } from "zod";

export const chatRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Pertanyaan minimal 3 karakter.")
    .max(1500, "Pertanyaan maksimal 1500 karakter."),
  mode: z.enum(["PUBLIC", "INTERNAL"]),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000)
      })
    )
    .max(10, "Riwayat percakapan maksimal 10 pesan.")
    .optional()
    .default([])
});

export const loginRequestSchema = z.object({
  username: z.string().trim().min(3, "Username wajib diisi.").max(80),
  password: z.string().min(6, "Password minimal 6 karakter.").max(128)
});

export const manifestEntrySchema = z.object({
  docId: z.string().trim().min(3),
  title: z.string().trim().min(3),
  category: z.string().trim().min(2),
  accessMode: z.enum(["PUBLIC", "INTERNAL"]),
  documentNumber: z.string().trim().min(3),
  version: z.string().trim().min(1),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD"),
  status: z.enum(["Published", "Draft", "Archived", "Review"]),
  workUnit: z.string().trim().min(2),
  filePath: z.string().trim().min(3),
  format: z.enum(["md", "txt", "pdf", "docx", "xlsx"]),
  requiresOcr: z.boolean().optional(),
  ocrLanguage: z.string().optional(),
  tags: z.array(z.string()).optional(),
  summary: z.string().optional(),
  updatedAt: z.string().trim().min(10)
});

export const manifestSchema = z.object({
  manifestVersion: z.string().trim().min(1),
  institution: z.string().trim().min(3),
  updatedAt: z.string().trim().min(10),
  documents: z.array(manifestEntrySchema).min(1)
});
