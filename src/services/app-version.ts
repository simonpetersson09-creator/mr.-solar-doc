/**
 * Installed app version for anonymous statistics ("1.1+3" = version + build).
 * Read once from the native shell; null on the web and until it is known.
 * Never throws: statistics must not affect the app.
 */
import { getPlatform } from "@/services/native-service";

let version: string | null = null;
let loading: Promise<void> | null = null;

export function formatAppVersion(info: { version?: unknown; build?: unknown }): string | null {
  const name = typeof info.version === "string" ? info.version.trim() : "";
  if (!/^[0-9]{1,4}(\.[0-9]{1,4}){0,3}$/.test(name)) return null;
  const build = typeof info.build === "string" ? info.build.trim() : "";
  return /^[0-9]{1,10}$/.test(build) ? `${name}+${build}` : name;
}

export function preloadAppVersion(): void {
  if (loading || typeof window === "undefined") return;
  try {
    if (getPlatform() === "web") return;
  } catch { return; }
  loading = (async () => {
    try {
      const { App } = await import("@capacitor/app");
      version = formatAppVersion(await App.getInfo());
    } catch { /* unknown version is fine */ }
  })();
}

export function currentAppVersion(): string | undefined {
  return version ?? undefined;
}
