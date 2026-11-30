/**
 * Validates an internal redirect path, rejecting protocol-relative (`//`)
 * and backslash (`/\`) open-redirect vectors.
 */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return null;
  }
  return raw;
}
