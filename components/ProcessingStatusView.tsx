"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Cpu, GitBranch, SkipForward } from "lucide-react";
import type { PublicDocumentMetadata } from "@/types";

interface ProcessingOverview {
  institution: string;
  schemaVersion: string;
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingProvider: string;
  chunkSizeTokens: number;
  chunkOverlapTokens: number;
  canSeeInternal: boolean;
  summary: {
    totalDocuments: number;
    publishedDocumentsIndexed: number;
    skippedDocuments: number;
    failedDocuments: number;
    totalChunks: number;
  };
  documents: PublicDocumentMetadata[];
}

export function ProcessingStatusView() {
  const [data, setData] = useState<ProcessingOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/knowledge", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const listener = () => void loadData();
    window.addEventListener("ketapang-session-updated", listener);
    return () => window.removeEventListener("ketapang-session-updated", listener);
  }, [loadData]);

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-pink-100 p-10 text-center text-sm text-slate-500">
        Memuat status pemrosesan pipeline...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-sm text-rose-700">
        Gagal memuat status pemrosesan.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Status Pemrosesan Knowledge Base</h1>
        <p className="text-sm text-slate-600 mt-1">
          Laporan hasil ekstraksi lokal, chunking, validasi status Published, dan Gemini embedding.
        </p>
      </div>

      {/* Config Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-pink-100 p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-pink-700 uppercase">
            <Cpu className="w-4 h-4" /> Konfigurasi Embedding
          </div>
          <div className="text-sm font-bold text-slate-900">{data.embeddingModel}</div>
          <div className="text-xs text-slate-600">
            Dimensi: <strong>{data.embeddingDimensions}</strong> • Provider:{" "}
            <span className="font-mono">{data.embeddingProvider}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-pink-100 p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-pink-700 uppercase">
            <Activity className="w-4 h-4" /> Parameter Chunking
          </div>
          <div className="text-sm font-bold text-slate-900">
            ~{data.chunkSizeTokens} token / chunk
          </div>
          <div className="text-xs text-slate-600">
            Overlap antar chunk: <strong>{data.chunkOverlapTokens} token</strong>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-pink-100 p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-pink-700 uppercase">
            <GitBranch className="w-4 h-4" /> Alur Pembaruan (Vercel)
          </div>
          <div className="text-xs text-slate-600 leading-relaxed">
            Pemrosesan dokumen dijalankan secara lokal melalui{" "}
            <code className="bg-pink-50 px-1 rounded">npm run kb:build</code>, lalu{" "}
            <code className="bg-pink-50 px-1 rounded">src/generated/kb-index.json</code> di-commit
            ke Git untuk deployment ulang Vercel (tanpa penyimpanan runtime).
          </div>
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="rounded-2xl bg-white border border-pink-100 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-pink-100 bg-pink-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-pink-900">
            Riwayat Pemrosesan per Dokumen ({data.documents.length})
          </span>
          <div className="flex items-center gap-4 text-slate-600">
            <span className="text-emerald-700 font-semibold">
              Terindeks: {data.summary.publishedDocumentsIndexed}
            </span>
            <span className="text-amber-700 font-semibold">
              Dilewati: {data.summary.skippedDocuments}
            </span>
            <span className="text-rose-700 font-semibold">
              Gagal: {data.summary.failedDocuments}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-pink-100 text-xs font-semibold text-slate-600 bg-white">
                <th className="py-3 px-4">ID &amp; Judul</th>
                <th className="py-3 px-4">Status Dokumen</th>
                <th className="py-3 px-4">Hasil Pipeline</th>
                <th className="py-3 px-4">Chunks</th>
                <th className="py-3 px-4">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pink-50">
              {data.documents.map((doc) => (
                <tr key={doc.docId} className="hover:bg-pink-50/20">
                  <td className="py-3 px-4">
                    <Link
                      href={`/knowledge/${doc.docId}`}
                      className="font-semibold text-slate-900 hover:text-pink-700"
                    >
                      {doc.title}
                    </Link>
                    <div className="text-xs text-slate-500">
                      {doc.docId} • {doc.accessMode} • v{doc.version}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">{doc.status}</td>
                  <td className="py-3 px-4">
                    {doc.processingState === "INDEXED" && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" /> INDEXED
                      </span>
                    )}
                    {doc.processingState === "SKIPPED_NON_PUBLISHED" && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                        <SkipForward className="w-3.5 h-3.5" /> SKIPPED
                      </span>
                    )}
                    {doc.processingState === "FAILED" && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                        <AlertTriangle className="w-3.5 h-3.5" /> FAILED
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono">{doc.chunkCount}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {doc.reason || `Berhasil diekstrak (${doc.pageCount} halaman)`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
