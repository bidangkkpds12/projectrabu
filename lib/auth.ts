import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { AuthSession, UserRole } from "@/types";

export const SESSION_COOKIE_NAME = "ketapang_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 jam

function getSessionSecret(): string {
  const configured = process.env.AUTH_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  // Fallback deterministik per proses hanya untuk dev lokal ketika secret belum disetel
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SESSION_SECRET wajib disetel di environment production.");
  }
  return "dev-only-ketapang-ephemeral-secret-change-in-prod";
}

function signPayload(encodedPayload: string): string {
  const hmac = crypto.createHmac("sha256", getSessionSecret());
  hmac.update(encodedPayload);
  return hmac.digest("base64url");
}

export function createSessionToken(user: {
  username: string;
  role: UserRole;
  displayName: string;
}): { token: string; session: AuthSession } {
  const session: AuthSession = {
    username: user.username,
    role: user.role,
    displayName: user.displayName,
    expiresAt: Date.now() + SESSION_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(session), "utf-8").toString("base64url");
  const signature = signPayload(encoded);
  return { token: `${encoded}.${signature}`, session };
}

export function verifySessionToken(token: string | undefined): AuthSession | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  try {
    const expectedSig = signPayload(encoded);
    const a = Buffer.from(providedSig, "utf-8");
    const b = Buffer.from(expectedSig, "utf-8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as AuthSession;

    if (!parsed.expiresAt || Date.now() > parsed.expiresAt) {
      return null;
    }

    if (parsed.role !== "ADMIN" && parsed.role !== "ASN") {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<AuthSession | null> {
  try {
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return verifySessionToken(rawCookie);
  } catch {
    return null;
  }
}

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function authenticateCredentials(
  username: string,
  password: string
): { username: string; role: UserRole; displayName: string } | null {
  const adminUser = process.env.ADMIN_USERNAME || "admin.ketapang";
  const adminPass = process.env.ADMIN_PASSWORD || "ChangeMeAdmin!2026";
  const asnUser = process.env.ASN_USERNAME || "asn.ketapang";
  const asnPass = process.env.ASN_PASSWORD || "ChangeMeASN!2026";

  if (safeCompare(username, adminUser) && safeCompare(password, adminPass)) {
    return {
      username: adminUser,
      role: "ADMIN",
      displayName: "Administrator Knowledge Base"
    };
  }

  if (safeCompare(username, asnUser) && safeCompare(password, asnPass)) {
    return {
      username: asnUser,
      role: "ASN",
      displayName: "ASN Dinas Ketapang"
    };
  }

  return null;
}
