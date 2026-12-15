import { Capacitor } from "@capacitor/core";

/**
 * Single typed interface for native capabilities.
 * UI -> Native Service -> Capacitor/Native (with web fallback).
 * Capacitor plugins are loaded lazily so the web build stays clean.
 */

export type HapticStyle = "light" | "medium" | "success" | "warning" | "error";

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

function getCapacitor(): CapacitorGlobal | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor ?? null;
}

export function isNativePlatform(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof window === "undefined") return false;

  // Keep protocol detection as a fallback for the first instant before the
  // native bridge has finished registering itself.
  return window.location.protocol === "capacitor:" || window.location.protocol === "ionic:";
}

export function getPlatform(): "ios" | "android" | "web" {
  const platform = Capacitor.getPlatform();
  if (platform === "ios" || platform === "android") return platform;
  return "web";
}

/** True only inside the native Android app (never on iOS or the web). */
export function isAndroidApp(): boolean {
  return isNativePlatform() && getPlatform() === "android";
}

const WEB_VIBRATION_PATTERN: Record<HapticStyle, number | number[]> = {
  light: 10,
  medium: 20,
  success: [10, 40, 10],
  warning: [20, 60, 20],
  error: [30, 60, 30, 60, 30],
};

/** Central haptic feedback entry point. */
export async function haptic(style: HapticStyle = "light"): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    if (isNativePlatform()) {
      const plugins = (window as unknown as {
        Capacitor?: { Plugins?: Record<string, { impact?: (o: unknown) => Promise<void>; notification?: (o: unknown) => Promise<void> }> };
      }).Capacitor?.Plugins;
      const haptics = plugins?.["Haptics"];
      if (haptics) {
        if (style === "light" || style === "medium") {
          await haptics.impact?.({ style: style === "light" ? "LIGHT" : "MEDIUM" });
        } else {
          await haptics.notification?.({ type: style.toUpperCase() });
        }
        return;
      }
    }
    navigator.vibrate?.(WEB_VIBRATION_PATTERN[style]);
  } catch {
    // Haptics are never critical.
  }
}

export interface ShareFileRequest {
  fileName: string;
  mimeType: string;
  blob: Blob;
  title?: string;
}

export type ShareOutcome =
  /** Shown in the phone's own document viewer (which also offers share/save). */
  | { status: "opened" }
  | { status: "shared" }
  | { status: "downloaded" }
  /** Neither share nor download could be delivered (sandboxed preview iframe with
   * blocked popups). The caller must offer the URL behind a real user click. */
  | { status: "blocked"; url: string };

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("read-failed"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Android only: the WebView ignores both the Web Share API with files and
 * `<a download>`, so the file is written to the app cache and handed to the
 * system share sheet (which also offers "Save to Files/Drive").
 * Returns false when the plugins are unavailable so the web path can run.
 */
async function shareFileAndroid(request: ShareFileRequest): Promise<boolean> {
  try {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import("@capacitor/filesystem"),
      import("@capacitor/share"),
    ]);
    const data = await blobToBase64(request.blob);
    const written = await Filesystem.writeFile({
      path: request.fileName,
      data,
      directory: Directory.Cache,
      recursive: true,
    });
    try {
      await Share.share({
        ...(request.title ? { title: request.title, dialogTitle: request.title } : {}),
        files: [written.uri],
      });
    } catch (error) {
      // Dismissing the share sheet is not a failure.
      if (/cancel/i.test(String((error as Error)?.message ?? error))) return true;
      throw error;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Store app (iOS and Android): writes the file to the app cache and shows it
 * in the system document viewer, so the report can be read at once; the
 * viewer itself offers share and save. Returns false when the plugins are
 * unavailable or no viewer can open the file, so the share path can run.
 */
async function openFileInNativeViewer(request: ShareFileRequest): Promise<boolean> {
  try {
    const [{ Filesystem, Directory }, { FileViewer }] = await Promise.all([
      import("@capacitor/filesystem"),
      import("@capacitor/file-viewer"),
    ]);
    const data = await blobToBase64(request.blob);
    const written = await Filesystem.writeFile({
      path: request.fileName,
      data,
      directory: Directory.Cache,
      recursive: true,
    });
    await FileViewer.openDocumentFromLocalPath({ path: written.uri });
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens an external URL. On Android it goes through the Capacitor Browser
 * (Custom Tab); elsewhere it returns false so the caller keeps the default
 * link behaviour (iOS and web are unchanged).
 */
export async function openExternalUrl(url: string): Promise<boolean> {
  if (!(isNativePlatform() && getPlatform() === "android")) return false;
  try {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url });
    return true;
  } catch {
    window.open(url, "_system");
    return true;
  }
}

/** Share a generated file via the native share sheet, with browser download fallback. */
export async function shareFile(request: ShareFileRequest): Promise<ShareOutcome> {
  if (typeof window === "undefined") return { status: "downloaded" };

  if (isNativePlatform() && (await openFileInNativeViewer(request))) {
    return { status: "opened" };
  }

  if (isNativePlatform() && getPlatform() === "android" && (await shareFileAndroid(request))) {
    return { status: "shared" };
  }

  const file = new File([request.blob], request.fileName, { type: request.mimeType });
  const navigatorWithShare = navigator as Navigator & {
    canShare?: (data: { files?: File[] }) => boolean;
    share?: (data: { files?: File[]; title?: string }) => Promise<void>;
  };

  if (navigatorWithShare.canShare?.({ files: [file] }) && navigatorWithShare.share) {
    try {
      await navigatorWithShare.share({ files: [file], ...(request.title ? { title: request.title } : {}) });
      return { status: "shared" };
    } catch {
      // Fall through to download.
    }
  }

  // Preview permits downloads in Chromium/Firefox. Only Safari's sandbox
  // blocks them; retain its in-app viewer fallback without blocking other
  // desktop browsers just because the app runs inside an iframe.
  const inIframe = window.self !== window.top;
  const safari = /Safari/i.test(navigator.userAgent) &&
    !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS|Android/i.test(navigator.userAgent);
  if (inIframe && safari) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("read-failed"));
      reader.readAsDataURL(request.blob);
    });
    return { status: "blocked", url: dataUrl };
  }

  const url = URL.createObjectURL(request.blob);


  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = request.fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  // Some engines (iOS WKWebView, Safari) abort the transfer if the object URL is
  // revoked immediately, so keep it alive for a while.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { status: "downloaded" };
}
