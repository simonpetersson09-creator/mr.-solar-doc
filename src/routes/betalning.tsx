import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Check, Crown, Loader2, Lock, ShieldCheck, Sun } from "lucide-react";
import { useCalculationStore } from "@/state/calculation-store";
import { readCalculationSnapshot } from "@/lib/calculation-snapshot";
import { formatDecimal } from "@/lib/format";
import { useAppLocale } from "@/hooks/use-app-locale";
import { Button } from "@/components/ui/button";
import { haptic, isAndroidApp } from "@/services/native-service";
import { storeTextKey } from "@/i18n/android-store";
import { usePurchaseStore } from "@/state/purchase-store";
import {
  PurchaseError,
  describePurchaseError,
  purchasePremium,
  purchaseUnlock,
} from "@/services/iap-service";
import { useStorePrices } from "@/hooks/use-store-prices";

import {
  reportPurchaseOutcome,
  unlockCalculationWithPremium,
  verifyPremium,
  verifyPurchase,
} from "@/services/purchase-service";
import { PREMIUM_QUERY_KEY, usePremium } from "@/hooks/use-premium";
import { drainPurchaseTransactions } from "@/services/purchase-recovery";
import { isDevUnlock } from "@/lib/dev-unlock";
import i18nInstance from "@/i18n";
import { reportLanguage } from "@/services/solar-report-service";
import { trackEvent } from "@/services/stats";
import { createVerificationLock } from "@/lib/verification-lock";



export const Route = createFileRoute("/betalning")({
  head: () => ({
    meta: [
      { title: i18nInstance.t("meta.paywall.title") },
      { name: "description", content: i18nInstance.t("meta.paywall.description") },
      { property: "og:title", content: i18nInstance.t("meta.paywall.title") },
      { property: "og:description", content: i18nInstance.t("meta.paywall.ogDescription") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PaywallPage,
});

type Phase = "idle" | "purchasing" | "verifying" | "failed" | "cancelled" | "retry";
type Choice = "unlock" | "premium";

function PaywallPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pending = usePurchaseStore((s) => s.pending);
  const rememberToken = usePurchaseStore((s) => s.rememberToken);
  const premium = usePremium();
  const unclaimedUnlock = usePurchaseStore((s) => s.unclaimedUnlock);
  const { locale } = useAppLocale();
  // Free preview: only the recommended system size is shown before purchase.
  // Everything else on the result page stays locked until the unlock is verified.
  const storedPreview = useCalculationStore((s) => (pending ? s.items[pending.id] : undefined));
  const preview = storedPreview?.snapshot ? (readCalculationSnapshot(storedPreview.snapshot)?.result ?? null) : null;
  const [phase, setPhase] = useState<Phase>("idle");
  const [choice, setChoice] = useState<Choice | null>(null);
  /** Re-runs verification for a purchase Apple has not propagated yet. */
  const resumeRef = useRef<(() => Promise<void>) | null>(null);
  const autoResumes = useRef(0);
  const verificationLock = useRef(createVerificationLock());
  // Boots StoreKit (also when /betalning is opened directly) and keeps prices
  // reactive: the plugin and its products arrive after the first render.
  const store = useStorePrices();
  const available = store.available;
  const canAttempt = store.diagnostics.supported || available;
  // Three clearly separated product-loading states. None of them is a payment
  // failure: StoreKit not having delivered a product must never be shown as
  // "the purchase could not be completed".
  const priceLoading = store.diagnostics.supported && store.status === "loading";
  const priceUnavailable = store.diagnostics.supported && store.status === "unavailable";
  // On the web there is no App Store, so a missing price is expected.
  const priceFallback = priceLoading ? t("paywall.priceLoading") : "—";
  // Per product: a purchase can only start when *that* product has both a
  // localized price and a purchasable offer. A missing Premium product must not
  // block the single-calculation unlock, and vice versa.
  const canBuyUnlock =
    canAttempt && (store.unlockStatus === "ready" || !store.diagnostics.supported);
  const canBuyPremium =
    canAttempt && (store.premiumStatus === "ready" || !store.diagnostics.supported);
  // Only offer "try again" when the plugin can actually reload products.
  const canRetryPrices = store.canRetry;



  // A paid unlock may be waiting in StoreKit's queue with no calculation to
  // apply to (reinstall, cleared local state). Now that a pending calculation
  // exists, drain the queue so the user is not charged twice.
  useEffect(() => {
    if (!pending || !unclaimedUnlock) return;
    void drainPurchaseTransactions(queryClient);
  }, [pending, unclaimedUnlock, queryClient]);

  // No calculation to unlock — send the user back to the wizard.
  useEffect(() => {
    if (!pending) void navigate({ to: "/" });
  }, [pending, navigate]);

  // Anonymous funnel stat: the paywall was actually shown. Combined with the
  // purchase_tap events this shows where buyers drop off.
  useEffect(() => {
    if (pending) trackEvent("paywall_view");
  }, [pending]);

  // Development: skip the paywall entirely so the result and PDF can be tested.
  useEffect(() => {
    if (isDevUnlock() && pending) {
      rememberToken(pending);
      void navigate({ to: "/resultat" });
    }
  }, [pending, rememberToken, navigate]);

  // Premium already active: the calculation is unlocked, no paywall needed.
  // The receipt row is marked paid server-side as well, so the calculation is
  // still listed as purchased after a reinstall or on another device.
  useEffect(() => {
    if (!premium.active || !pending) return;
    void unlockCalculationWithPremium({
      data: {
        id: pending.id,
        accessToken: pending.accessToken,
        deviceId: usePurchaseStore.getState().ensureDeviceId(),
      },
    }).catch(() => undefined);
    rememberToken(pending);
    void navigate({ to: "/resultat" });
  }, [premium.active, pending, rememberToken, navigate]);

  // Only the StoreKit price is ever shown: it is already localised for the
  // user's storefront. Without it we show a neutral text — never a fabricated
  // amount or currency.
  const unlockPrice = store.unlock;
  const premiumPrice = store.premium;
  const busy = phase === "purchasing" || phase === "verifying";

  // A completed purchase that Apple has not made visible yet must never be a
  // dead end: keep re-checking in the background (the user can also tap retry).
  useEffect(() => {
    if (phase !== "retry" || !resumeRef.current) return;
    if (autoResumes.current >= 6) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      autoResumes.current += 1;
      void resumeRef.current?.();
    }, 5000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [phase]);

  /**
   * Apple needs a moment before a fresh transaction is visible to the server
   * API (seconds, in Sandbox/App Review). Retrying a "pending" verification is
   * what turns a scary "purchase failed" into a completed purchase.
   */
  async function verifyWithRetry<T extends { status: string }>(
    run: () => Promise<T>,
    isPending: (result: T) => boolean,
  ): Promise<T> {
    let result = await run();
    for (const delay of [1500, 2500, 4000, 6000]) {
      if (!isPending(result)) return result;
      await new Promise((resolve) => setTimeout(resolve, delay));
      result = await run();
    }
    return result;
  }

  /**
   * Finishes an already approved unlock: verification only. Kept separate so a
   * purchase the store has not propagated yet can be re-checked from the
   * "retry" state instead of leaving the buyer stranded on the paywall.
   */
  async function settleUnlock(
    receipt: { transactionId: string; purchaseToken: string | null; orderId: string | null },
    finish: () => Promise<void>,
  ) {
    if (!pending || !verificationLock.current.acquire()) return;
    resumeRef.current = () => settleUnlock(receipt, finish);
    setChoice("unlock");
    setPhase("verifying");
    try {
      const verified = await verifyWithRetry(
        () =>
          verifyPurchase({
            data: {
              id: pending.id,
              accessToken: pending.accessToken,
              transactionId: receipt.transactionId,
              purchaseToken: receipt.purchaseToken ?? undefined,
              orderId: receipt.orderId ?? undefined,
            },
          }),
        (result) => result.status === "pending",
      );
      if (verified.status === "paid") {
        await finish();
        resumeRef.current = null;
        rememberToken(pending);
        void haptic("success");
        void navigate({ to: "/resultat" });
        return;
      }
      // Pending: leave the transaction unfinished so the store redelivers it
      // and the recovery hook can verify it again.
      if (verified.status !== "pending") resumeRef.current = null;
      setPhase(verified.status === "pending" ? "retry" : "failed");
    } catch (error) {
      console.warn("[iap] unlock verification failed", describePurchaseError(error));
      setPhase("retry");
    } finally {
      verificationLock.current.release();
    }
  }

  async function handleUnlock() {
    if (!pending || busy) return;
    void haptic("medium");
    trackEvent("purchase_tap_unlock");
    setChoice("unlock");
    setPhase("purchasing");
    try {
      const { transactionId, purchaseToken, orderId, finish } = await purchaseUnlock();
      await settleUnlock({ transactionId, purchaseToken, orderId }, finish);
    } catch (error) {
      const reason = error instanceof PurchaseError ? error.reason : "failed";
      const detail = describePurchaseError(error);
      console.warn("[iap] unlock purchase failed", detail);
      if (reason !== "unavailable") {
        await reportPurchaseOutcome({
          data: {
            id: pending.id,
            accessToken: pending.accessToken,
            status: reason === "cancelled" ? "cancelled" : "failed",
            reason: detail,
          },
        }).catch(() => undefined);
      }
      setPhase(reason === "cancelled" ? "cancelled" : "failed");
    }
  }

  /** Verification half of the Premium purchase; re-runnable from "retry". */
  async function settlePremium(
    receipt: { transactionId: string; purchaseToken: string | null; orderId: string | null },
    finish: () => Promise<void>,
  ) {
    if (!pending || !verificationLock.current.acquire()) return;
    resumeRef.current = () => settlePremium(receipt, finish);
    setChoice("premium");
    setPhase("verifying");
    try {
      const verified = await verifyWithRetry(
        () =>
          verifyPremium({
            data: {
              deviceId: usePurchaseStore.getState().ensureDeviceId(),
              transactionId: receipt.transactionId,
              purchaseToken: receipt.purchaseToken ?? undefined,
              orderId: receipt.orderId ?? undefined,
            },
          }),
        (result) => result.status === "pending",
      );
      if (verified.status === "active") {
        await finish();
        resumeRef.current = null;
        await queryClient.invalidateQueries({ queryKey: PREMIUM_QUERY_KEY });
        // Record the receipt server-side too, so this calculation stays
        // available after a reinstall instead of only in local state.
        await unlockCalculationWithPremium({
          data: {
            id: pending.id,
            accessToken: pending.accessToken,
            deviceId: usePurchaseStore.getState().ensureDeviceId(),
          },
        }).catch(() => undefined);
        rememberToken(pending);
        void haptic("success");
        void navigate({ to: "/resultat" });
        return;
      }
      if (verified.status === "inactive" || verified.status === "failed") {
        await finish();
        resumeRef.current = null;
        setPhase("failed");
        return;
      }
      setPhase("retry");
    } catch (error) {
      console.warn("[iap] premium verification failed", describePurchaseError(error));
      setPhase("retry");
    } finally {
      verificationLock.current.release();
    }
  }

  async function handlePremium() {
    if (!pending || busy) return;
    void haptic("medium");
    trackEvent("purchase_tap_premium");
    setChoice("premium");
    setPhase("purchasing");
    try {
      const { transactionId, purchaseToken, orderId, finish } = await purchasePremium();
      await settlePremium({ transactionId, purchaseToken, orderId }, finish);
    } catch (error) {
      const reason = error instanceof PurchaseError ? error.reason : "failed";
      console.warn("[iap] premium purchase failed", describePurchaseError(error));
      setPhase(reason === "cancelled" ? "cancelled" : "failed");
    }
  }

  function busyLabel() {
    return phase === "verifying" ? t("paywall.verifying") : t(storeTextKey(isAndroidApp(), "purchasing", "paywall.purchasing"));
  }

  return (
    <div className="surface-sun flex h-dvh max-h-dvh flex-col overflow-hidden">
      <main
        className="scrollbar-hidden mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        style={{ paddingTop: "max(var(--safe-top-min), calc(0.25rem + env(safe-area-inset-top)))" }}
      >
        <header className="flex items-center gap-3">
          <button
            type="button"
            aria-label={t("common.back")}
            onClick={() => {
              void haptic("light");
              void navigate({ to: "/" });
            }}
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/50 bg-primary text-primary-foreground shadow-lg shadow-primary/40 transition-transform active:scale-90"
          >
            <ArrowLeft className="size-4" />
          </button>
          <h1 className="text-base leading-tight font-semibold text-foreground">
            {t("paywall.title")}
          </h1>
        </header>

        {/* The PDF falls back to English for scripts jsPDF cannot shape. Say so
            before the purchase, not after. */}
        {reportLanguage(i18n.language) !== i18n.language ? (
          <p className="rounded-2xl bg-card px-4 py-3 text-sm text-foreground shadow-sm">
            {t("paywall.reportInEnglish")}
          </p>
        ) : null}

        {preview ? (
          <section className="glass-primary surface-strong rounded-3xl p-5 text-primary-foreground">
            <h2 className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-white">
              <Sun className="size-4" /> {t("result.recommendedArray")}
            </h2>
            <div className="mt-2.5 rounded-2xl bg-white/10 p-3 text-center">
              <p className="text-[11px] font-semibold tracking-wide text-white/60 uppercase">
                {t("result.panelPowerLabel")}
              </p>
              <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-white tabular-nums">
                {formatDecimal(preview.installedKwp, locale)}{" "}
                <span className="text-base font-semibold text-white/80">kWp</span>
              </p>
              <p className="text-[11px] text-white/60">
                {t("result.panelCount", { count: preview.panelCount })}
              </p>
            </div>
            <div className="mt-2.5 grid gap-2" aria-label={t("result.locked")}>
              {(["sectionProduction", "sectionYourSolar", "sectionEconomy"] as const).map((key) => (
                <div key={key} className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 px-3 py-2.5">
                  <span className="min-w-0 text-sm font-semibold text-white">{t(`result.${key}`)}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span aria-hidden="true" className="h-3 w-16 rounded-full bg-white/30 blur-[3px]" />
                    <Lock className="size-4 text-white/80" />
                  </span>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Option 1 — one calculation */}
        <section className="cta-primary flex flex-col gap-3 rounded-3xl p-4 text-primary-foreground">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground shadow-md shadow-accent/40">
              <Lock className="size-5" />
            </span>
            <div className="flex flex-1 flex-col">
              <p className="text-sm font-bold">{t("paywall.single.title")}</p>
              <p className="text-xl font-bold tabular-nums">
                {unlockPrice ?? priceFallback}
              </p>
              <p className="text-sm text-primary-foreground/80">{t("paywall.single.body")}</p>
            </div>
          </div>
          <Button
            size="lg"
            className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
            disabled={!canBuyUnlock || busy}
            onClick={() => void handleUnlock()}
          >
            {busy && choice === "unlock" ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {busyLabel()}
              </>
            ) : !canBuyUnlock && priceLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {t("paywall.priceLoading")}
              </>
            ) : (
              unlockPrice
                ? t("paywall.single.cta", { price: unlockPrice })
                : t("paywall.single.ctaNoPrice")
            )}
          </Button>

        </section>

        {/* Option 2 — Premium */}
        <section className="cta-primary flex flex-col gap-3 rounded-3xl border-2 border-accent/70 p-4 text-primary-foreground">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground shadow-md shadow-accent/40">
              <Crown className="size-5" />
            </span>
            <div className="flex flex-1 flex-col">
              <p className="text-sm font-bold">{t("paywall.premium.title")}</p>
              <p className="text-xl font-bold tabular-nums">
                {premiumPrice
                  ? t("paywall.premium.price", { price: premiumPrice })
                  : priceFallback}
              </p>
              <p className="text-sm text-primary-foreground/80">{t("paywall.premium.body")}</p>
            </div>
          </div>
          <ul className="flex flex-col gap-1.5">
            {["calculations", "pdf", "result"].map((key) => (
              <li key={key} className="flex items-start gap-2 text-sm text-primary-foreground/90">
                <Check className="mt-0.5 size-4 shrink-0 text-accent" />
                <span>{t(`paywall.premium.includes.${key}`)}</span>
              </li>
            ))}
          </ul>
          <Button
            size="lg"
            className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
            disabled={!canBuyPremium || busy}
            onClick={() => void handlePremium()}
          >
            {busy && choice === "premium" ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {busyLabel()}
              </>
            ) : !canBuyPremium && priceLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {t("paywall.priceLoading")}
              </>
            ) : (
              t("paywall.premium.cta")
            )}
          </Button>

          <p className="text-[11px] text-primary-foreground/70">{t("paywall.premium.renewal")}</p>
        </section>

        {!canAttempt ? (
          <p className="rounded-2xl bg-card px-4 py-3 text-sm text-foreground shadow-sm">
            {t(storeTextKey(isAndroidApp(), "appOnly", "paywall.appOnly"))}
          </p>
        ) : null}

        {isDevUnlock() ? (
          <Button
            size="lg"
            variant="outline"
            className="w-full"
            onClick={() => {
              if (pending) rememberToken(pending);
              void navigate({ to: "/resultat" });
            }}
          >
            {t("paywall.devContinue")}
          </Button>
        ) : null}


        

        {phase === "cancelled" ? (
          <p className="text-sm text-muted-foreground">{t("paywall.cancelled")}</p>
        ) : null}
        {/* Product loading problem — neutral, never a payment failure. */}
        {priceUnavailable && phase !== "failed" ? (
          <div className="flex flex-col gap-2">
            <p role="status" className="text-sm text-foreground">
              {t(storeTextKey(isAndroidApp(), "priceUnavailable", "paywall.priceUnavailable"))}
            </p>
            {canRetryPrices ? (
              <Button
                size="lg"
                variant="outline"
                className="w-full"
                onClick={() => store.retry()}
              >
                {t("common.retry")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {/* Only shown after a real, attempted purchase failed. */}
        {phase === "failed" ? (
          <div className="flex flex-col gap-2">
            <p role="alert" className="text-sm text-destructive">
              {t("paywall.failed")}
            </p>
            <Button
              size="lg"
              variant="outline"
              className="w-full"
              onClick={() => {
                setPhase("idle");
                store.retry();
              }}
            >
              {t("common.retry")}
            </Button>
          </div>
        ) : null}

        {phase === "retry" ? (
          <div className="flex flex-col gap-2">
            <p role="status" className="text-sm text-foreground">
              {t("paywall.retry")}
            </p>
            <Button
              size="lg"
              variant="outline"
              className="w-full"
              onClick={() => {
                autoResumes.current = 0;
                void resumeRef.current?.();
              }}
            >
              {t("common.retry")}
            </Button>
          </div>
        ) : null}

        <p className="flex items-center justify-center gap-1.5 pb-1 text-center text-[11px] text-muted-foreground">
          <ShieldCheck className="size-3.5" /> {t(storeTextKey(isAndroidApp(), "storeNote", "paywall.appleNote"))}
        </p>
      </main>
    </div>
  );
}
