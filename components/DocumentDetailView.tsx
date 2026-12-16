"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, FileText, Layers, Lock, ShieldCheck } from "lucide-react";
import type { KnowledgeChunk, PublicDocumentMetadata } from "@/types";

interface DocumentDetailResponse {
  document: PublicDocumentMetadata;
  chunks: Array<Omit<KnowledgeChunk, "embedding">>;
}

export function DocumentDetailView({ docId }: { docId: string }) {
  const [data, setData] = useState<DocumentDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/knowledge/${encodeURIComponent(docId)}`, {
        cache: "no-store"
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || "Dokumen tidak ditemukan atau membutuhkan autentikasi ASN.");
        setData(null);
        return;
      }
      setData(await res.json());
    } catch {
      setError("Gagal memuat detail dokumen.");
    } finally {
      setLoading(false);
    }
  }, [docId]);

  useEffect(() => {
    loadDetail();
    const listener = () => void loadDetail();
    window.addEventListener("ketapang-session-updated", listener);
    return () => window.removeEventListener("ketapang-session-updated", listener);
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-pink-100 p-10 text-center text-sm text-slate-500">
        Memuat detail dokumen...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl bg-white border border-pink-200 p-8 max-w-xl mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-pink-50 text-pink-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Akses Terbatas / Tidak Ditemukan</h1>
        <p className="text-sm text-slate-600">{error}</p>
        <div className="flex items-center justify-center gap-3">
          <Link
            href="/knowledge"
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200"
          >
            Kembali ke Dashboard
          </Link>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("ketapang-open-login"))}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-pink-600 hover:bg-pink-700"
          >
            Masuk ASN / Admin
          </button>
        </div>
      </div>
    );
  }

  const { document, chunks } = data;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/knowledge"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-700 hover:text-pink-800"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Dashboard Knowledge Base
        </Link>
      </div>

      {/* Metadata Card */}
      <div className="rounded-2xl bg-white border border-pink-100 shadow-2xs p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-pink-700">
              <FileText className="w-4 h-4" />
              {document.docId} • {document.documentNumber}
            </div>
            <h1 className="text-xl font-bold text-slate-900">{document.title}</h1>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                document.accessMode === "INTERNAL"
                  ? "bg-rose-100 text-rose-800"
                  : "bg-pink-100 text-pink-800"
              }`}
            >
              {document.accessMode}
            </span>
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                document.status === "Published"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {document.status}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-pink-100 text-xs">
          <div>
            <div className="text-slate-400">Kategori</div>
            <div className="font-semibold text-slate-800 mt-0.5">{document.category}</div>
          </div>
          <div>
            <div className="text-slate-400">Versi</div>
            <div className="font-semibold text-slate-800 mt-0.5">v{document.version}</div>
          </div>
          <div>
            <div className="text-slate-400">Tanggal Berlaku</div>
            <div className="font-semibold text-slate-800 mt-0.5">{document.effectiveDate}</div>
          </div>
          <div>
            <div className="text-slate-400">Unit Kerja</div>
            <div className="font-semibold text-slate-800 mt-0.5">{document.workUnit}</div>
          </div>
          <div>
            <div className="text-slate-400">Halaman / Chunks</div>
            <div className="font-semibold text-slate-800 mt-0.5">
              {document.pageCount} hal • {document.chunkCount} chunks
            </div>
          </div>
          <div>
            <div className="text-slate-400">OCR / Format</div>
            <div className="font-semibold text-slate-800 mt-0.5">
              {document.format.toUpperCase()} • {document.usedOcr ? "OCR Aktif" : "Teks Langsung"}
            </div>
          </div>
        </div>

        {document.reason && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800">
            <strong>Status Pemrosesan ({document.processingState}):</strong> {document.reason}
          </div>
        )}
      </div>

      {/* Chunks Preview */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Layers className="w-4 h-4 text-pink-600" />
          Daftar Chunks Terindeks ({chunks.length})
        </h2>

        {chunks.length === 0 ? (
          <div className="rounded-2xl bg-white border border-pink-100 p-6 text-sm text-slate-500">
            Dokumen ini tidak memiliki chunk aktif pada indeks retrieval (kemungkinan berstatus
            non-Published atau gagal diproses).
          </div>
        ) : (
          <div className="space-y-3">
            {chunks.map((chunk) => (
              <div
                key={chunk.chunkId}
                className="rounded-2xl bg-white border border-pink-100 p-4 space-y-2 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-bold text-pink-800 flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {chunk.chunkId} • Halaman {chunk.pageNumber} • {chunk.section}
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-pink-50 border border-pink-100 text-[11px] text-pink-700 font-mono">
                    ~{chunk.tokenEstimate} token
                  </span>
                </div>
                <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {chunk.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
