/**
 * Paywall bypass for development and the private Lovable preview.
 *
 * Enabled when Vite runs in development (`import.meta.env.DEV`) or when the app
 * is served from the private Lovable preview hosts:
 *   - `id-preview--<id>.lovable.app`
 *   - `*.lovableproject.com`
 *
 * The published site (custom domain or `<name>.lovable.app` without the
 * `id-preview--` prefix) never matches, so real users always see the paywall.
 */
function isPreviewHost(hostname: string): boolean {
  if (hostname.endsWith(".lovableproject.com")) return true;
  return hostname.startsWith("id-preview--") && hostname.endsWith(".lovable.app");
}

/**
 * Preview-only: opening any page with `?visaLas=1` shows the real paywall for
 * the rest of that browser tab, so the locked view can be inspected.
 */
function previewLockRequested(): boolean {
  try {
    if (new URLSearchParams(location.search).get("visaLas") === "1") {
      sessionStorage.setItem("mrsd-show-lock", "1");
    }
    return sessionStorage.getItem("mrsd-show-lock") === "1";
  } catch {
    return false;
  }
}

export function isDevUnlock(): boolean {
  if (typeof location === "undefined" || typeof location.hostname !== "string") {
    return import.meta.env.DEV === true;
  }
  if (previewLockRequested()) return false;
  if (import.meta.env.DEV === true) return true;
  return isPreviewHost(location.hostname);
}

// Capture `?visaLas=1` as soon as the app loads, before the router can
// normalise the URL and drop the parameter.
if (typeof location !== "undefined") previewLockRequested();
