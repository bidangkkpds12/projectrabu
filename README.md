# DINAS KETAPANG — Chatbot Smart Assistant

Aplikasi web **Next.js Full-Stack + Google Gemini API** untuk mendukung pekerjaan ASN **DINAS KETAPANG (Dinas Ketahanan Pangan)** dan menyediakan informasi pelayanan publik resmi secara akurat, cepat, dan aman **tanpa database eksternal** (tanpa Supabase, Firebase, PostgreSQL, MongoDB, SQLite, atau Pinecone).

---

## Arsitektur Utama

Aplikasi dipisahkan menjadi 4 modul utama di sisi server:

1. **Chat Engine (`app/api/chat/route.ts`, `components/ChatInterface.tsx`)**
   - Mengelola pertanyaan pengguna, mode (`PUBLIC` / `INTERNAL`), riwayat percakapan sementara (maks. 6 giliran), pembuatan embedding pertanyaan, pemanggilan Retrieval Engine, dan pengembalian jawaban beserta referensi sumber.
2. **Knowledge Engine (`lib/knowledge-engine.ts`, `lib/retrieval-service.ts`, `lib/access-control.ts`)**
   - Membaca `src/generated/kb-index.json`, mengelola metadata/klasifikasi dokumen, melakukan **cosine similarity** dalam TypeScript (maks. 5 chunk terbaik), memfilter dokumen berstatus `Published`, serta menerapkan RBAC `PUBLIC`/`INTERNAL` sepenuhnya di sisi server.
3. **Knowledge Management (`app/knowledge/`, `app/processing/`, `app/api/knowledge/`)**
   - Dashboard inventaris dokumen, filter mode/status, detail dokumen beserta chunk terindeks, versi, unit kerja, waktu pembaruan, serta status hasil pemrosesan pipeline.
4. **Gemini Engine (`lib/gemini-service.ts`, `lib/embedding-service.ts`, `lib/system-prompt.ts`)**
   - Menggunakan `@google/genai` SDK dengan model embedding `gemini-embedding-001` (`outputDimensionality: 768`) dan model chat `gemini-2.5-flash` (dapat dikonfigurasi melalui environment variable).

---

## Struktur Folder

```text
├── app/
│   ├── api/
│   │   ├── auth/          # Login, logout, session (HTTP-only signed cookie)
│   │   ├── chat/          # Endpoint RAG Chat (POST)
│   │   ├── health/        # Status layanan & indeks
│   │   └── knowledge/     # Daftar & detail metadata dokumen terfilter RBAC
│   ├── knowledge/         # Dashboard KB & halaman detail dokumen
│   ├── processing/        # Halaman status pemrosesan pipeline
│   ├── globals.css        # Tema utama PINK DINAS KETAPANG
│   ├── layout.tsx
│   └── page.tsx           # Halaman utama Chatbot
├── components/            # Komponen UI React (Client Components)
├── knowledge-base/
│   ├── manifest.json      # Daftar master metadata seluruh dokumen
│   ├── internal/          # Dokumen khusus ASN (sop, regulasi, administrasi, template)
│   └── public/            # Dokumen publik (pelayanan, regulasi, faq)
├── lib/                   # Layanan inti (parser, chunking, embedding, retrieval, RBAC, auth, Gemini)
├── scripts/
│   ├── extract-documents.ts
│   ├── build-knowledge-base.ts
│   └── validate-knowledge-base.ts
├── src/generated/
│   └── kb-index.json      # Generated Knowledge Base index (dibundel untuk runtime Vercel)
├── tests/
│   └── rag-security.test.ts
├── types/
│   └── index.ts
├── .env.example
├── next.config.ts
├── package.json
└── vercel.json
```

---

## Panduan Instalasi & Menjalankan Secara Lokal

### 1. Prasyarat
- Node.js 20+ (direkomendasikan Node.js 22 LTS)
- npm 10+
- Google Gemini API Key (dari Google AI Studio)

### 2. Instalasi Dependensi & Konfigurasi Environment
```bash
npm install
cp .env.example .env.local
```

Isi variabel wajib pada `.env.local`:
- `GEMINI_API_KEY`: API key Google Gemini (hanya di server, **jangan** pakai `NEXT_PUBLIC_`).
- `AUTH_SESSION_SECRET`: string acak minimal 32 karakter untuk signing cookie sesi.
- `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ASN_USERNAME`, `ASN_PASSWORD`: kredensial login ASN/Admin.

### 3. Validasi & Build Knowledge Base
```bash
# Validasi manifest, struktur folder, dan file sumber
npm run kb:validate

# Ekstraksi teks, chunking (~700 token, overlap ~100), dan Gemini embedding (768 dimensi)
npm run kb:build

# Validasi ulang hasil kb-index.json
npm run kb:validate
```

> **Catatan Mode Offline:** Jika `GEMINI_API_KEY` belum diisi saat menjalankan `npm run kb:build`, script akan menampilkan peringatan dan memakai `local-fallback` embedding 768 dimensi khusus untuk pengujian lokal. Untuk produksi, jalankan `npm run kb:build -- --strict-gemini` dengan `GEMINI_API_KEY` aktif agar seluruh embedding berasal dari `gemini-embedding-001`.

### 4. Verifikasi Kode & Jalankan Aplikasi
```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run dev
```

Buka `http://localhost:3000`.

---

## Panduan Pengelolaan Dokumen (Knowledge Base)

1. Simpan dokumen baru (`.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`) ke folder yang sesuai:
   - Publik: `knowledge-base/public/{pelayanan|regulasi|faq}/`
   - Internal ASN: `knowledge-base/internal/{sop|regulasi|administrasi|template}/`
2. Tambahkan atau perbarui entri metadata pada `knowledge-base/manifest.json` (`docId`, `title`, `category`, `accessMode`, `documentNumber`, `version`, `effectiveDate`, `status`, `workUnit`, `filePath`, `format`, `updatedAt`).
3. Hanya dokumen dengan `"status": "Published"` yang akan diindeks dan dipakai oleh chatbot. Dokumen berstatus `Draft`, `Review`, atau `Archived` otomatis dilewati dan dicatat pada halaman **Status Pemrosesan**.
4. **OCR Offline untuk PDF Hasil Scan**:
   - Tambahkan `"requiresOcr": true` dan `"ocrLanguage": "ind"` pada manifest.
   - `lib/document-parser.ts` menggunakan `tesseract.js` secara lokal sebelum deployment.
   - *Keterbatasan teknis yang transparan*: Node.js tidak merasterisasi PDF menjadi gambar secara bawaan tanpa native binary. Untuk PDF scan, sediakan gambar halaman sidecar (`namafile-page-1.png`, dst.) di folder yang sama atau pasang `pdftoppm` (Poppler) secara lokal agar `kb:extract` / `kb:build` dapat melakukan OCR otomatis.
5. Jalankan `npm run kb:build` dan `npm run kb:validate`, lalu commit perubahan (`knowledge-base/` dan `src/generated/kb-index.json`) ke Git.

---

## Panduan Deployment ke Vercel

1. **Kompatibilitas Serverless Vercel**:
   - Aplikasi tidak menulis data permanen ke filesystem runtime, tidak memakai SQLite, dan tidak mengandalkan `/tmp` untuk state permanen.
   - `src/generated/kb-index.json` dibundel langsung bersama aplikasi server-side (`outputFileTracingExcludes` mengecualikan berkas mentah `knowledge-base/` dari bundle fungsi agar ukuran bundle tetap ramping dan berkas mentah internal tidak ikut terpaket).
   - Runtime menggunakan Node.js (`vercel.json`).
2. **Pemisahan Deployment Publik vs Internal (Opsional)**:
   - Jika Anda men-deploy instance **khusus publik** di Vercel yang tidak boleh memuat data internal sama sekali, set environment variable `PUBLIC_ONLY_DEPLOYMENT=true` sebelum menjalankan `npm run kb:build` dan pada Vercel Environment Variables. Dengan demikian dokumen `INTERNAL` tidak dimasukkan ke `kb-index.json` dan mode `INTERNAL` dinonaktifkan di server.
3. **Environment Variables di Vercel Dashboard**:
   - `GEMINI_API_KEY`
   - `GEMINI_CHAT_MODEL` (default: `gemini-2.5-flash`)
   - `GEMINI_EMBEDDING_MODEL` (default: `gemini-embedding-001`)
   - `GEMINI_EMBEDDING_DIM` (default: `768`)
   - `AUTH_SESSION_SECRET` (wajib minimal 32 karakter acak di produksi)
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ASN_USERNAME`, `ASN_PASSWORD`
   - `PUBLIC_ONLY_DEPLOYMENT` (`false` atau `true`)
4. **Alur Pembaruan Konten**:
   - Karena tidak ada database eksternal maupun upload permanen di runtime, setiap pembaruan dokumen dilakukan lewat Git: edit `knowledge-base/` -> `npm run kb:build` -> `git push` -> Vercel otomatis melakukan deployment ulang.
