"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bot,
  Database,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  X
} from "lucide-react";
import { AuthModal } from "@/components/AuthModal";

interface SessionState {
  authenticated: boolean;
  user: {
    username: string;
    role: string;
    displayName: string;
  } | null;
  canUseInternal: boolean;
  publicOnlyDeployment: boolean;
}

export function Navbar() {
  const pathname = usePathname();
  const [session, setSession] = useState<SessionState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const fetchSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as SessionState;
        setSession(data);
        window.dispatchEvent(new CustomEvent("ketapang-session-updated", { detail: data }));
      }
    } catch {
      // Abaikan error sementara
    }
  }, []);

  useEffect(() => {
    fetchSession();
    const openLoginListener = () => setModalOpen(true);
    window.addEventListener("ketapang-open-login", openLoginListener);
    return () => window.removeEventListener("ketapang-open-login", openLoginListener);
  }, [fetchSession]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await fetchSession();
  }

  const navLinks = [
    { href: "/", label: "Chatbot", icon: Bot },
    { href: "/knowledge", label: "Knowledge Base", icon: Database },
    { href: "/processing", label: "Status Pemrosesan", icon: Activity }
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-pink-100 bg-white/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-600 to-rose-500 text-white flex items-center justify-center shadow-sm shadow-pink-200 group-hover:scale-105 transition-transform">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold tracking-tight text-slate-900">
                DINAS <span className="text-pink-600">KETAPANG</span>
              </div>
              <div className="text-[11px] text-slate-500 hidden sm:block">
                Smart Assistant ASN &amp; Pelayanan Publik
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-pink-50 text-pink-700 border border-pink-200"
                      : "text-slate-600 hover:bg-pink-50/60 hover:text-pink-700"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2">
            {session?.authenticated && session.user ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-pink-100 text-pink-800 border border-pink-200">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {session.user.role} • {session.user.username}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-pink-600 hover:bg-pink-700 shadow-xs transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                Masuk ASN / Admin
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle Menu"
            className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-pink-50"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-pink-100 bg-white px-4 py-3 space-y-2">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium ${
                    isActive
                      ? "bg-pink-50 text-pink-700 border border-pink-200"
                      : "text-slate-600 hover:bg-pink-50"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
            <div className="pt-2 border-t border-pink-100">
              {session?.authenticated && session.user ? (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-pink-700">
                    {session.user.role} ({session.user.username})
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Keluar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setModalOpen(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-pink-600"
                >
                  <LogIn className="w-4 h-4" /> Masuk ASN / Admin
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <AuthModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={fetchSession}
      />
    </>
  );
}
