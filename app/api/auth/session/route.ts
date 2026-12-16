import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { canUseInternalMode, isPublicOnlyDeployment } from "@/lib/access-control";

export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession();

  return NextResponse.json({
    authenticated: Boolean(session),
    user: session
      ? {
          username: session.username,
          role: session.role,
          displayName: session.displayName
        }
      : null,
    canUseInternal: canUseInternalMode(session),
    publicOnlyDeployment: isPublicOnlyDeployment()
  });
}
