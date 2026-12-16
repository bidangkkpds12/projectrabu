"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Database,
  Eye,
  FileText,
  Lock,
  Search,
  Layers
} from "lucide-react";
import type { PublicDocumentMetadata } from "@/types";

interface KnowledgeOverviewResponse {
  institution: string;
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingProvider: string;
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

export function KnowledgeDashboard() {
  const [data, setData] = useState<KnowledgeOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [accessFilter, setAccessFilter] = useState<"ALL" | "PUBLIC" | "INTERNAL">("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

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

  const filteredDocs = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.documents.filter((doc) => {
      if (accessFilter !== "ALL" && doc.accessMode !== accessFilter) return false;
      if (statusFilter !== "ALL" && doc.status !== statusFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.docId.toLowerCase().includes(q) ||
        doc.documentNumber.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        doc.workUnit.toLowerCase().includes(q)
      );
    });
  }, [data, search, accessFilter, statusFilter]);

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-pink-100 p-10 text-center text-sm text-slate-500">
        Memuat inventaris Knowledge Base...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-sm text-rose-700">
        Gagal memuat data Knowledge Base.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Dashboard Knowledge Base
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inventaris dokumen resmi, metadata versi, status publikasi, dan jumlah chunk terindeks.
          </p>
        </div>
        {!data.canSeeInternal && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("ketapang-open-login"))}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-pink-50 text-pink-800 border border-pink-200 hover:bg-pink-100 transition-colors"
          >
            <Lock className="w-4 h-4" />
            Masuk ASN untuk melihat dokumen INTERNAL
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-pink-100 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Dokumen Terlihat</span>
            <FileText className="w-4 h-4 text-pink-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {data.summary.totalDocuments}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {data.canSeeInternal ? "Publik + Internal" : "Hanya Dokumen Publik"}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-pink-100 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Status Published</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2">
            {data.summary.publishedDocumentsIndexed}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Aktif digunakan untuk RAG
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-pink-100 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Chunks</span>
            <Layers className="w-4 h-4 text-pink-600" />
          </div>
          <div className="text-2xl font-bold text-pink-700 mt-2">
            {data.summary.totalChunks}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Vektor {data.embeddingDimensions}d ({data.embeddingModel})
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-pink-100 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pembaruan Indeks</span>
            <Clock className="w-4 h-4 text-pink-600" />
          </div>
          <div className="text-sm font-bold text-slate-900 mt-2">
            {new Date(data.generatedAt).toLocaleString("id-ID", {
              dateStyle: "medium",
              timeStyle: "short"
            })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Provider: {data.embeddingProvider}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-pink-100 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, ID, nomor dokumen, kategori, atau unit kerja..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-pink-200 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
          />
        </div>
        <select
          value={accessFilter}
          onChange={(e) => setAccessFilter(e.target.value as "ALL" | "PUBLIC" | "INTERNAL")}
          className="rounded-xl border border-pink-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
        >
          <option value="ALL">Semua Mode Akses</option>
          <option value="PUBLIC">PUBLIC</option>
          {data.canSeeInternal && <option value="INTERNAL">INTERNAL</option>}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-pink-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
        >
          <option value="ALL">Semua Status</option>
          <option value="Published">Published</option>
          <option value="Draft">Draft</option>
          <option value="Archived">Archived</option>
          <option value="Review">Review</option>
        </select>
      </div>

      {/* Document Table */}
      <div className="rounded-2xl bg-white border border-pink-100 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-pink-50/80 border-b border-pink-100 text-xs font-semibold text-pink-900">
                <th className="py-3.5 px-4">Dokumen &amp; Nomor</th>
                <th className="py-3.5 px-4">Kategori / Unit Kerja</th>
                <th className="py-3.5 px-4">Akses</th>
                <th className="py-3.5 px-4">Versi</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Chunks</th>
                <th className="py-3.5 px-4">Diperbarui</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pink-50">
              {filteredDocs.map((doc) => (
                <tr key={doc.docId} className="hover:bg-pink-50/30 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{doc.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {doc.docId} • {doc.documentNumber} • .{doc.format.toUpperCase()}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="text-xs font-medium text-slate-800">{doc.category}</div>
                    <div className="text-[11px] text-slate-500">{doc.workUnit}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        doc.accessMode === "INTERNAL"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-pink-100 text-pink-800"
                      }`}
                    >
                      {doc.accessMode}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono text-slate-700">
                    v{doc.version}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        doc.status === "Published"
                          ? "bg-emerald-100 text-emerald-800"
                          : doc.status === "Archived"
                            ? "bg-slate-200 text-slate-700"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {doc.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-semibold text-slate-700">
                    {doc.chunkCount}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                    {new Date(doc.updatedAt).toLocaleDateString("id-ID")}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <Link
                      href={`/knowledge/${doc.docId}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-pink-700 bg-pink-50 hover:bg-pink-100 border border-pink-200 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Detail
                    </Link>
                  </td>
                </tr>
              ))}
              {filteredDocs.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    <Database className="w-6 h-6 mx-auto mb-2 text-pink-300" />
                    Tidak ada dokumen yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
