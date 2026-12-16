import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  authenticateCredentials,
  createSessionToken
} from "@/lib/auth";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { loginRequestSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const clientId = getClientIdentifier(request);
  const limit = checkRateLimit(`login:${clientId}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan masuk. Silakan tunggu 1 menit." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = loginRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Input login tidak valid." },
      { status: 400 }
    );
  }

  const user = authenticateCredentials(parsed.data.username, parsed.data.password);
  if (!user) {
    return NextResponse.json(
      { error: "Username atau password tidak sesuai." },
      { status: 401 }
    );
  }

  const { token, session } = createSessionToken(user);
  const response = NextResponse.json({
    authenticated: true,
    user: {
      username: session.username,
      role: session.role,
      displayName: session.displayName
    }
  });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8
  });

  return response;
}
