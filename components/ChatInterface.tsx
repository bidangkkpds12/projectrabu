"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Bot,
  ExternalLink,
  FileText,
  Lock,
  PlusCircle,
  Send,
  Sparkles,
  User
} from "lucide-react";
import type { AccessMode, ChatResponsePayload, SourceReference } from "@/types";

interface MessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: AccessMode;
  sources?: SourceReference[];
  modelUsed?: string;
  disclaimer?: string;
  timestamp: string;
}

const PUBLIC_SUGGESTIONS = [
  "Apa saja persyaratan pendaftaran PSAT-PDUK dan berapa biayanya?",
  "Kapan jadwal dan apa syarat pembelian Gerakan Pangan Murah (GPM)?",
  "Bagaimana cara menghubungi loket pelayanan dan pengaduan Dinas Ketapang?",
  "Apakah masyarakat terdampak bencana dikenakan biaya untuk bantuan CPPD?"
];

const INTERNAL_SUGGESTIONS = [
  "Bagaimana langkah operasional ASN dalam menyalurkan CPPD kondisi darurat?",
  "Apa langkah tindak lanjut jika hasil rapid test keamanan pangan di pasar positif?",
  "Apa saja kelengkapan berkas SPJ perjalanan dinas ASN dan batas waktunya?",
  "Bagaimana format resmi dan kode bidang pada Nota Dinas Dinas Ketapang?"
];

const MAX_CLIENT_HISTORY = 10;

export function ChatInterface() {
  const [mode, setMode] = useState<AccessMode>("PUBLIC");
  const [canUseInternal, setCanUseInternal] = useState(false);
  const [publicOnlyDeployment, setPublicOnlyDeployment] = useState(false);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    async function checkSession() {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setCanUseInternal(Boolean(data.canUseInternal));
          setPublicOnlyDeployment(Boolean(data.publicOnlyDeployment));
          if (!data.canUseInternal) {
            setMode("PUBLIC");
          }
        }
      } catch {
        // Biarkan default PUBLIC
      }
    }

    checkSession();

    const onSessionUpdate = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail) {
        setCanUseInternal(Boolean(detail.canUseInternal));
        setPublicOnlyDeployment(Boolean(detail.publicOnlyDeployment));
        if (!detail.canUseInternal) {
          setMode("PUBLIC");
        }
      }
    };

    window.addEventListener("ketapang-session-updated", onSessionUpdate);
    return () => window.removeEventListener("ketapang-session-updated", onSessionUpdate);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  function handleModeSelect(targetMode: AccessMode) {
    setError(null);
    if (targetMode === "INTERNAL") {
      if (publicOnlyDeployment) {
        setError("Deployment ini dikonfigurasi khusus untuk layanan PUBLIC.");
        return;
      }
      if (!canUseInternal) {
        window.dispatchEvent(new CustomEvent("ketapang-open-login"));
        return;
      }
    }
    setMode(targetMode);
  }

  function handleNewConversation() {
    setMessages([]);
    setError(null);
    setInput("");
  }

  async function submitQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (trimmed.length < 3) {
      setError("Pertanyaan minimal 3 karakter.");
      return;
    }

    setError(null);
    const userMsg: MessageItem = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      mode,
      timestamp: new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit"
      })
    };

    const nextMessages = [...messages, userMsg].slice(-MAX_CLIENT_HISTORY);
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const historyPayload = nextMessages
        .slice(-6, -1)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          mode,
          history: historyPayload
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal memproses pertanyaan.");
        return;
      }

      const payload = data as ChatResponsePayload;
      const assistantMsg: MessageItem = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: payload.answer,
        mode: payload.mode,
        sources: payload.sources,
        modelUsed: payload.modelUsed,
        disclaimer: payload.disclaimer,
        timestamp: new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit"
        })
      };

      setMessages((prev) => [...prev, assistantMsg].slice(-MAX_CLIENT_HISTORY));
    } catch {
      setError("Koneksi ke server gagal. Periksa jaringan Anda lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!loading) {
      void submitQuestion(input);
    }
  }

  const suggestions = mode === "INTERNAL" ? INTERNAL_SUGGESTIONS : PUBLIC_SUGGESTIONS;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Sidebar Panel */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl bg-white border border-pink-100 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-pink-700 bg-pink-50 px-2.5 py-1 rounded-full border border-pink-200">
              <Sparkles className="w-3.5 h-3.5" />
              Mode Layanan
            </span>
            <button
              type="button"
              onClick={handleNewConversation}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-700 hover:text-pink-800 hover:bg-pink-50 px-2.5 py-1.5 rounded-lg transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              Percakapan Baru
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleModeSelect("PUBLIC")}
              className={`rounded-xl p-3 text-left border transition-all ${
                mode === "PUBLIC"
                  ? "bg-pink-600 text-white border-pink-600 shadow-sm shadow-pink-200"
                  : "bg-pink-50/40 text-slate-700 border-pink-100 hover:border-pink-300"
              }`}
            >
              <div className="text-xs font-bold">PUBLIC</div>
              <div
                className={`text-[11px] mt-0.5 ${
                  mode === "PUBLIC" ? "text-pink-100" : "text-slate-500"
                }`}
              >
                Pelayanan &amp; FAQ Publik
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleModeSelect("INTERNAL")}
              className={`rounded-xl p-3 text-left border transition-all ${
                mode === "INTERNAL"
                  ? "bg-pink-600 text-white border-pink-600 shadow-sm shadow-pink-200"
                  : "bg-pink-50/40 text-slate-700 border-pink-100 hover:border-pink-300"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span>INTERNAL</span>
                {!canUseInternal && <Lock className="w-3.5 h-3.5 text-pink-600" />}
              </div>
              <div
                className={`text-[11px] mt-0.5 ${
                  mode === "INTERNAL" ? "text-pink-100" : "text-slate-500"
                }`}
              >
                ASN, SOP &amp; Template
              </div>
            </button>
          </div>

          <div className="rounded-xl bg-pink-50/70 border border-pink-100 p-3 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-pink-900">
              Cakupan Mode {mode === "INTERNAL" ? "INTERNAL (ASN)" : "PUBLIC (Masyarakat)"}
            </div>
            {mode === "INTERNAL" ? (
              <p>
                Administrasi ASN, SOP darurat CPPD, juknis pengawasan pangan, pedoman LAKIP/SPJ,
                regulasi internal, dan template Nota Dinas.
              </p>
            ) : (
              <p>
                Informasi layanan PSAT-PDUK, persyaratan, alur pelayanan, Gerakan Pangan Murah,
                biaya &amp; waktu layanan, FAQ, serta kontak resmi instansi.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-pink-100 shadow-xs p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <BookOpen className="w-4 h-4 text-pink-600" />
            Contoh Pertanyaan
          </div>
          <div className="space-y-2">
            {suggestions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => submitQuestion(q)}
                className="w-full text-left text-xs p-3 rounded-xl border border-pink-100 bg-white hover:bg-pink-50 hover:border-pink-300 text-slate-700 transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="lg:col-span-8 flex flex-col rounded-2xl bg-white border border-pink-100 shadow-xs overflow-hidden min-h-[600px] max-h-[78vh]">
        <div className="px-5 py-3.5 border-b border-pink-100 bg-gradient-to-r from-pink-50 to-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-pink-600 text-white flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900">
                Asisten Cerdas DINAS KETAPANG
              </h1>
              <p className="text-[11px] text-slate-500">
                Jawaban berbasis dokumen resmi berstatus Published • Maks. 5 referensi terbaik
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              mode === "INTERNAL"
                ? "bg-rose-100 text-rose-800 border-rose-200"
                : "bg-pink-100 text-pink-800 border-pink-200"
            }`}
          >
            MODE {mode}
          </span>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[#fffcfd]">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-12 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-pink-100 text-pink-600 flex items-center justify-center">
                <Bot className="w-7 h-7" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                Selamat Datang di Asisten DINAS KETAPANG
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ajukan pertanyaan seputar layanan publik ketahanan pangan atau (khusus ASN
                terautentikasi) SOP dan administrasi internal. Setiap jawaban disertai referensi
                dokumen resmi.
              </p>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {msg.role === "assistant" && (
                <div className="w-8 h-8 rounded-xl bg-pink-600 text-white flex items-center justify-center shrink-0 mt-1">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm space-y-3 ${
                  msg.role === "user"
                    ? "bg-pink-600 text-white rounded-tr-xs"
                    : "bg-white border border-pink-100 text-slate-800 rounded-tl-xs shadow-2xs"
                }`}
              >
                <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>

                {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                  <div className="pt-2 border-t border-pink-100 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-pink-700 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      Referensi Dokumen Resmi ({msg.sources.length})
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {msg.sources.map((src, idx) => (
                        <div
                          key={`${src.docId}-${idx}`}
                          className="rounded-xl bg-pink-50/70 border border-pink-100 p-2.5 text-xs space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/knowledge/${src.docId}`}
                              className="font-semibold text-pink-900 hover:text-pink-600 inline-flex items-center gap-1"
                            >
                              {src.title}
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </Link>
                            <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-pink-200 text-pink-700">
                              {(src.similarityScore * 100).toFixed(0)}% cocok
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>No: {src.documentNumber}</span>
                            <span>v{src.version}</span>
                            <span>Hal. {src.pageNumber}</span>
                            <span>{src.section}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {msg.disclaimer && (
                  <div className="text-[10px] text-slate-400 pt-1">{msg.disclaimer}</div>
                )}

                <div
                  className={`text-[10px] ${
                    msg.role === "user" ? "text-pink-100 text-right" : "text-slate-400"
                  }`}
                >
                  {msg.timestamp} {msg.modelUsed ? `• ${msg.modelUsed}` : ""}
                </div>
              </div>

              {msg.role === "user" && (
                <div className="w-8 h-8 rounded-xl bg-pink-100 text-pink-700 flex items-center justify-center shrink-0 mt-1">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-pink-600 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 animate-pulse" />
              </div>
              <div className="rounded-2xl bg-white border border-pink-100 px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
                <span className="inline-flex gap-1">
                  <span className="w-2 h-2 rounded-full bg-pink-500 animate-bounce" />
                  <span className="w-2 h-2 rounded-full bg-pink-400 animate-bounce [animation-delay:120ms]" />
                  <span className="w-2 h-2 rounded-full bg-pink-300 animate-bounce [animation-delay:240ms]" />
                </span>
                Mencari chunk relevan &amp; menyusun jawaban resmi...
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Error banner */}
        {error && (
          <div className="mx-5 mb-3 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Input Form */}
        <form
          onSubmit={handleFormSubmit}
          className="p-4 border-t border-pink-100 bg-white flex items-end gap-2"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (!loading && input.trim().length >= 3) {
                  void submitQuestion(input);
                }
              }
            }}
            rows={2}
            maxLength={1500}
            placeholder={
              mode === "INTERNAL"
                ? "Tanyakan SOP, aturan pengawasan, SPJ, atau template Nota Dinas..."
                : "Tanyakan layanan PSAT-PDUK, Gerakan Pangan Murah, jadwal, atau kontak resmi..."
            }
            className="flex-1 resize-none rounded-xl border border-pink-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500 bg-pink-50/20"
          />
          <button
            type="submit"
            disabled={loading || input.trim().length < 3}
            className="h-11 px-4 rounded-xl bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
      </section>
    </div>
  );
}
