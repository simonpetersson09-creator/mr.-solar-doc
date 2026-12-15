import { useEffect, useRef, useState } from "react";
import { trackDetail, trackEvent } from "@/services/stats";
import { useStepTelemetry } from "@/hooks/use-step-telemetry";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import i18n from "@/i18n";
import { toast } from "sonner";
import { AddressStep } from "@/components/steps/AddressStep";
import { RoofStep } from "@/components/steps/RoofStep";
import { ConsumptionStep } from "@/components/steps/ConsumptionStep";
import { FuseStep } from "@/components/steps/FuseStep";
import { AssumptionsStep } from "@/components/steps/AssumptionsStep";
import { SimulatingOverlay } from "@/components/SimulatingOverlay";
import { useCreatePendingCalculation } from "@/hooks/use-create-pending-calculation";
import { usePurchaseStore } from "@/state/purchase-store";
import { unlockCalculationWithPremium } from "@/services/purchase-service";
import { useWizardStore } from "@/state/wizard-store";
import { isValidConnectionCapacity } from "@/config/connection-capacity";
import { isDevUnlock } from "@/lib/dev-unlock";
import { WelcomePage } from "@/components/WelcomePage";
import { OperationTimeoutError, withDeadline } from "@/lib/operation-deadline";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: i18n.t("meta.home.title") },
      { name: "description", content: i18n.t("meta.home.description") },
      { property: "og:title", content: i18n.t("meta.home.title") },
      { property: "og:description", content: i18n.t("meta.home.ogDescription") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WizardPage,
});

const TOTAL_STEPS = 5;

function WizardPage() {
  const navigate = useNavigate();
  const createPending = useCreatePendingCalculation();
  // "Simulerar"-overlay while step 5's calculation runs (Mr. Battery Doc-style).
  const [simulating, setSimulating] = useState(false);
  const [simDone, setSimDone] = useState(false);
  const [preparationError, setPreparationError] = useState<string | null>(null);
  const preparing = useRef(false);
  const hasStarted = useWizardStore((s) => s.hasStarted);
  const setStarted = useWizardStore((s) => s.setStarted);
  // Country never drives the UI language; only technical/economic profiles.
  const persistedStep = useWizardStore((s) => s.currentStep);
  const setStep = useWizardStore((s) => s.setCurrentStep);
  const location = useWizardStore((s) => s.location);
  const tiltDegrees = useWizardStore((s) => s.tiltDegrees);
  const resource = useWizardStore((s) => s.resource);
  const annualConsumptionKwh = useWizardStore((s) => s.annualConsumptionKwh);
  const connectionCapacity = useWizardStore((s) => s.connectionCapacity);

  // Never resume past the first step that still lacks data — otherwise a
  // returning user lands on step 5 and gets an empty result page.
  // The cached solar resource counts as step 2 data: a storage migration can
  // drop it, and without it the engine silently produces no result.
  const maxReachableStep = !location
    ? 1
    : tiltDegrees === null || !resource
      ? 2
      : !annualConsumptionKwh
        ? 3
        : !isValidConnectionCapacity(connectionCapacity)
          ? 4
          : 5;
  const step = Math.min(persistedStep, maxReachableStep);

  const leaveStep = useStepTelemetry(step, hasStarted);
  const goNext = (to: number) => { leaveStep("done"); setStep(to); };
  const goBack = (to: number) => { leaveStep("back"); setStep(to); };

  const handleCalculate = async () => {
    if (preparing.current) return;
    preparing.current = true;
    leaveStep("done");
    trackEvent("calculate", 5);
    setPreparationError(null);
    setSimulating(true);
    setSimDone(false);
    const startedAt = Date.now();
    const finish = (to: "/resultat" | "/betalning") => {
      setSimDone(true);
      window.setTimeout(() => {
        preparing.current = false;
        void navigate({ to });
      }, 480);
    };
    try {
      const created = await createPending();
      const wait = 1200 - (Date.now() - startedAt);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      if (!created.ok) {
        setSimulating(false);
        setSimDone(false);
        preparing.current = false;
        trackDetail("error_shown", "calculation_unavailable", 5);
        setPreparationError(i18n.t("result.calculationUnavailable"));
        return;
      }
      if (created.reused) {
        toast.success(i18n.t("result.revisionUsed", { left: created.revisionsLeft }));
        finish("/resultat");
        return;
      }
      const pending = usePurchaseStore.getState().pending;
      if ((created.premiumActive || isDevUnlock()) && pending) {
        usePurchaseStore.getState().rememberToken(pending);
        // Entitlement remains server-verified; history marking cannot leave the UI stuck.
        if (created.premiumActive) {
          await withDeadline(() => unlockCalculationWithPremium({
            data: { ...pending, deviceId: usePurchaseStore.getState().ensureDeviceId() },
          }), 8_000).catch(() => null);
        }
        finish("/resultat");
        return;
      }
      finish("/betalning");
    } catch (error) {
      setSimulating(false);
      setSimDone(false);
      preparing.current = false;
      const timedOut = error instanceof OperationTimeoutError;
      trackDetail("error_shown", timedOut ? "preparation_timeout" : "preparation_failed", 5);
      setPreparationError(i18n.t(timedOut ? "address.preparationTimeout" : "address.preparationError"));
    }
  };

  if (!hasStarted) {
    return (
      <WelcomePage
        onStart={() => {
          trackEvent("wizard_start");
          setStarted(true);
        }}
      />
    );
  }

  if (step === 1) {
    return <AddressStep totalSteps={TOTAL_STEPS} onNext={() => goNext(2)} />;
  }
  if (step === 2) {
    return (
      <RoofStep totalSteps={TOTAL_STEPS} onBack={() => goBack(1)} onNext={() => goNext(3)} />
    );
  }
  if (step === 3) {
    return (
      <ConsumptionStep
        totalSteps={TOTAL_STEPS}
        onBack={() => goBack(2)}
        onNext={() => goNext(4)}
      />
    );
  }
  if (step === 4) {
    return (
      <FuseStep
        totalSteps={TOTAL_STEPS}
        onBack={() => goBack(3)}
        onSubmit={() => goNext(5)}
      />
    );
  }
  return (
    <>
      <SimulatingOverlay active={simulating} done={simDone} />
      <AssumptionsStep
        totalSteps={TOTAL_STEPS}
        preparationError={preparationError}
        onBack={() => goBack(4)}
        onSubmit={() => void handleCalculate()}
      />
    </>
  );
}
