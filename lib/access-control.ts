import type { AccessMode, AuthSession, KnowledgeChunk, PublicDocumentMetadata, UserRole } from "@/types";

export function isPublicOnlyDeployment(): boolean {
  return process.env.PUBLIC_ONLY_DEPLOYMENT === "true";
}

export function canUseInternalMode(session: AuthSession | null): boolean {
  if (isPublicOnlyDeployment()) {
    return false;
  }
  if (!session) {
    return false;
  }
  return session.role === "ASN" || session.role === "ADMIN";
}

export function canViewKnowledgeDashboard(session: AuthSession | null): boolean {
  if (!session) return false;
  return session.role === "ASN" || session.role === "ADMIN";
}

export function canViewInternalMetadata(session: AuthSession | null): boolean {
  if (isPublicOnlyDeployment()) return false;
  if (!session) return false;
  return session.role === "ASN" || session.role === "ADMIN";
}

export function resolveAllowedModesForUser(
  requestedMode: AccessMode,
  session: AuthSession | null
): { allowed: boolean; effectiveMode: AccessMode; reason?: string } {
  if (requestedMode === "PUBLIC") {
    return { allowed: true, effectiveMode: "PUBLIC" };
  }

  if (isPublicOnlyDeployment()) {
    return {
      allowed: false,
      effectiveMode: "PUBLIC",
      reason: "Deployment ini dikonfigurasi khusus untuk mode PUBLIC."
    };
  }

  if (!canUseInternalMode(session)) {
    return {
      allowed: false,
      effectiveMode: "PUBLIC",
      reason: "Akses mode INTERNAL memerlukan autentikasi ASN atau Admin DINAS KETAPANG."
    };
  }

  return { allowed: true, effectiveMode: "INTERNAL" };
}

export function filterChunksByAccess(
  chunks: KnowledgeChunk[],
  mode: AccessMode,
  session: AuthSession | null
): KnowledgeChunk[] {
  const allowInternal = mode === "INTERNAL" && canUseInternalMode(session);

  return chunks.filter((chunk) => {
    if (chunk.status !== "Published") {
      return false;
    }
    if (chunk.accessMode === "PUBLIC") {
      return true;
    }
    if (chunk.accessMode === "INTERNAL") {
      return allowInternal;
    }
    return false;
  });
}

export function filterDocumentMetadataForUser(
  documents: PublicDocumentMetadata[],
  session: AuthSession | null
): PublicDocumentMetadata[] {
  const allowInternal = canViewInternalMetadata(session);
  return documents.filter((doc) => {
    if (doc.accessMode === "INTERNAL" && !allowInternal) {
      return false;
    }
    return true;
  });
}

export function hasAdminRole(role: UserRole | undefined): boolean {
  return role === "ADMIN";
}
