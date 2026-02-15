/**
 * Returns a safe API base URL for the current runtime.
 *
 * Why:
 * - In production the app is typically served over HTTPS.
 * - Browsers block "mixed content" (HTTPS page calling HTTP API).
 * - If `VITE_API_URL` is set to an `http://...` URL, requests will fail with
 *   "Network error: Load failed" and "requested insecure content".
 *
 * Behavior:
 * - If no base URL is configured, return '' (same-origin).
 * - If the page is HTTPS and the configured base URL is HTTP, return '' (same-origin).
 * - Otherwise, return the configured base URL without a trailing slash.
 */
export function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL || '').trim();
  if (!configured) return '';

  // When served over HTTPS, never allow an HTTP API base (mixed content).
  if (typeof window !== 'undefined' && window.location?.protocol === 'https:' && configured.startsWith('http://')) {
    return '';
  }

  return configured.replace(/\/+$/, '');
}

