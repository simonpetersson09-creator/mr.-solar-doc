import { useEffect, useRef } from "react";
import { stepTimeBucket } from "@/lib/stat-events";
import { resetStepChoices, trackDetail, trackEvent } from "@/services/stats";
import { useWizardStore, type WizardState } from "@/state/wizard-store";

/** Answers a user sets by tapping rather than typing, per step. */
const STEP_ANSWER_KEYS: Record<number, readonly (keyof WizardState)[]> = {
  1: ["location"],
  2: ["orientation", "tiltDegrees", "azimuthDegrees"],
  3: ["consumptionShape"],
  4: ["connectionOptionId", "mainFuseAmp", "connectionCapacity", "panelMainBreakerA", "busbarRatingA", "gridConfirmed"],
  5: ["selfConsumptionShare", "loadProfileClass", "selfConsumedValuePerKwh", "exportValuePerKwh",
    "acceptedPaybackYears", "priceScenario", "customPriceChangePercent", "quotePrice"],
};
/** Defaults a step writes while mounting are not the user's own input. */
const MOUNT_GRACE_MS = 500;

/**
 * Anonymous funnel statistics for one wizard step: shown, something entered,
 * left forwards/backwards/to the background, with the time spent in coarse
 * intervals. Only observes; it never reads or sends what was entered.
 */
export function useStepTelemetry(step: number, active: boolean) {
  const visit = useRef<{ step: number; enteredAt: number; input: boolean; exited: boolean } | null>(null);

  useEffect(() => {
    if (!active) return;
    const current = { step, enteredAt: Date.now(), input: false, exited: false };
    visit.current = current;
    resetStepChoices();
    trackEvent("step_view", step);

    const markInput = () => {
      if (current.input) return;
      current.input = true;
      trackEvent("step_input", step);
    };
    const keys = STEP_ANSWER_KEYS[step] ?? [];
    const unsubscribe = useWizardStore.subscribe((state, previous) => {
      if (Date.now() - current.enteredAt < MOUNT_GRACE_MS) return;
      if (keys.some((key) => state[key] !== previous[key])) markInput();
    });
    const onHidden = () => {
      if (document.visibilityState !== "hidden" || current.exited) return;
      current.exited = true;
      trackDetail("step_exit", stepTimeBucket(Date.now() - current.enteredAt), step);
    };
    document.addEventListener("input", markInput, true);
    document.addEventListener("change", markInput, true);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      unsubscribe();
      document.removeEventListener("input", markInput, true);
      document.removeEventListener("change", markInput, true);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [active, step]);

  /** Call just before moving to another step. */
  return (direction: "done" | "back") => {
    const current = visit.current;
    if (!current) return;
    trackDetail(direction === "done" ? "step_done" : "step_back", stepTimeBucket(Date.now() - current.enteredAt), current.step);
  };
}
