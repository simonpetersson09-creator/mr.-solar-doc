/**
 * Fire-and-forget anonymous usage statistics. Never throws, never blocks UI.
 */
import i18n from "@/i18n";
import { NATIVE_BACKEND_URL } from "@/config/native-backend";
import { getPlatform } from "@/services/native-service";
import { currentAppVersion, preloadAppVersion } from "@/services/app-version";
import { usePurchaseStore } from "@/state/purchase-store";
import { useWizardStore } from "@/state/wizard-store";
import type { AdLaunchEvent } from "@/lib/ad-launch-events";
import type { DetailUsageEvent, PlainUsageEvent, UsageDetail } from "@/lib/stat-events";


/** Ad telemetry uses existing anonymous app IDs, never web or consent values. */
export function trackAdLaunchEvent(event: AdLaunchEvent): void {
  try {
    if (typeof window === "undefined" || getPlatform() === "web") return;
    send(event, undefined, undefined, false);
  } catch { /* Do not interfere with ads. */ }
}

/** Events with a detail code: the code must come from the shared catalogue. */
export function trackDetail<E extends DetailUsageEvent>(event: E, detail: UsageDetail<E>, step?: number): void {
  send(event, step, detail);
}

const choicesSent = new Set<string>();
/** A chosen input method, reported at most once per step visit. */
export function trackStepChoice(step: number, detail: UsageDetail<"step_choice">): void {
  const key = `${step}:${detail}`;
  if (choicesSent.has(key)) return;
  choicesSent.add(key);
  send("step_choice", step, detail);
}
/** Called when a step is (re)entered so its choices can be reported again. */
export function resetStepChoices(): void {
  choicesSent.clear();
}

export function trackEvent(event: PlainUsageEvent | AdLaunchEvent, step?: number): void {
  send(event, step);
}

// Read the installed version early so the first event already carries it.
preloadAppVersion();

/** A remounting screen must not report the same thing twice in a row. */
const REPEAT_WINDOW_MS = 1_000;
let lastSent: { key: string; at: number } | null = null;

function send(event: string, step?: number, detail?: string, skipRepeats = true): void {
  if (typeof window === "undefined") return;
  const key = `${event}|${step ?? ""}|${detail ?? ""}`;
  const now = Date.now();
  if (skipRepeats && lastSent && lastSent.key === key && now - lastSent.at < REPEAT_WINDOW_MS) return;
  lastSent = { key, at: now };
  try {
    const platform = getPlatform();
    const base = platform === "web" ? "" : NATIVE_BACKEND_URL;
    const country = useWizardStore.getState().location?.countryCode?.toUpperCase();
    const body = {
      deviceId: usePurchaseStore.getState().ensureDeviceId(),
      event,
      step,
      detail,
      appVersion: currentAppVersion(),
      country: country && /^[A-Z]{2}$/.test(country) ? country : undefined,
      platform,
      language: i18n.language?.slice(0, 20),
    };
    void fetch(`${base}/api/public/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // statistics must never affect the app
  }
}
