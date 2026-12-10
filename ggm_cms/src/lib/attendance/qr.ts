const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ParsedQrIdentity =
  | { kind: "person"; id: string }
  | { kind: "profile"; id: string }
  | { kind: "uuid"; id: string };

/**
 * Generates a minimal QR payload containing only the person_id (no PII).
 */
export function encodePersonQrPayload(personId: string): string {
  return `ggm:person:${personId}`;
}

/**
 * Generates a minimal QR payload containing only the profile_id (no PII).
 */
export function encodeProfileQrPayload(profileId: string): string {
  return `ggm:profile:${profileId}`;
}

/**
 * Parses a scanned QR string into a person_id or profile_id reference.
 * Accepts `ggm:person:<uuid>`, `ggm:profile:<uuid>`, JSON `{ person_id | profile_id }`,
 * or a bare UUID.
 */
export function parseAttendanceQrPayload(
  raw: string
): ParsedQrIdentity | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("ggm:person:")) {
    const id = trimmed.slice("ggm:person:".length).trim();
    return UUID_REGEX.test(id) ? { kind: "person", id } : null;
  }

  if (trimmed.startsWith("ggm:profile:")) {
    const id = trimmed.slice("ggm:profile:".length).trim();
    return UUID_REGEX.test(id) ? { kind: "profile", id } : null;
  }

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as {
        person_id?: unknown;
        profile_id?: unknown;
      };
      if (
        typeof parsed.person_id === "string" &&
        UUID_REGEX.test(parsed.person_id)
      ) {
        return { kind: "person", id: parsed.person_id };
      }
      if (
        typeof parsed.profile_id === "string" &&
        UUID_REGEX.test(parsed.profile_id)
      ) {
        return { kind: "profile", id: parsed.profile_id };
      }
    } catch {
      return null;
    }
  }

  if (UUID_REGEX.test(trimmed)) {
    return { kind: "uuid", id: trimmed };
  }

  return null;
}
