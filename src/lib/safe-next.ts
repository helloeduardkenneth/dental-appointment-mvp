/**
 * Validates a post-login `?next=` redirect target (L-3 open-redirect defense).
 * Returns a same-origin relative path ("/path?query#hash") or null when unsafe.
 *
 * Rejects:
 * - missing/empty values
 * - any backslash (browsers normalize "\\" to "/", so "/\\evil.com" becomes "//evil.com")
 * - ASCII control characters / whitespace used to smuggle schemes
 * - values that do not start with a single "/"
 * - anything whose resolved origin differs from the current origin
 */
export function getSafeNextPath(
  nextPath: string | null | undefined,
  currentOrigin: string
): string | null {
  if (!nextPath) return null;
  if (nextPath.includes("\\")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\s]/.test(nextPath)) return null;
  if (!nextPath.startsWith("/") || nextPath.startsWith("//")) return null;

  try {
    const url = new URL(nextPath, currentOrigin);
    if (url.origin !== currentOrigin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
