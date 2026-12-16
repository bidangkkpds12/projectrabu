import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "DINAS KETAPANG | Smart Assistant & Knowledge Base",
  description:
    "Asisten Cerdas ASN dan Layanan Informasi Publik Dinas Ketahanan Pangan berbasis dokumen resmi."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen flex flex-col bg-[#fffafb] text-[#1f1722]">
        <Navbar />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
        <footer className="border-t border-pink-100 bg-white/80 py-4 text-center text-xs text-slate-500">
          <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              <strong className="text-pink-700">DINAS KETAPANG</strong> — Asisten Cerdas &amp; Basis
              Pengetahuan Resmi
            </span>
            <span>File-based RAG (Next.js + Gemini + Vercel) • Tanpa Database Eksternal</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
