import { useState, type ReactNode } from "react";
import { AdPrivacyButton } from "@/components/AdPrivacyButton";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Crown,
  FileText,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { haptic, isAndroidApp, openExternalUrl } from "@/services/native-service";
import { storeTextKey } from "@/i18n/android-store";
import {
  PurchaseError,
  describePurchaseError,
  isPurchaseAvailable,
  purchasePremium,
  refreshPurchases,
} from "@/services/iap-service";
import { useStorePrices } from "@/hooks/use-store-prices";

import { fetchPremiumStatus, verifyPremium } from "@/services/purchase-service";
import { usePurchaseStore } from "@/state/purchase-store";
import { useCalculationStore } from "@/state/calculation-store";
import { eraseDeviceData } from "@/services/purchase-service";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useWizardStore } from "@/state/wizard-store";
import { trackDetail } from "@/services/stats";
import { drainPurchaseTransactions } from "@/services/purchase-recovery";
import { PREMIUM_QUERY_KEY, usePremium } from "@/hooks/use-premium";
import { CALCULATION_VERSION } from "@/config/constants";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export const Route = createFileRoute("/installningar")({
  head: () => ({
    meta: [
      { title: "Inställningar — Mr. Solar Doc" },
      { name: "description", content: "Hantera premium och ditt abonnemang i Mr. Solar Doc." },
      { property: "og:title", content: "Inställningar — Mr. Solar Doc" },
      { property: "og:description", content: "Hantera premium och ditt abonnemang i Mr. Solar Doc." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const LEGAL_URL = "https://solar-doc-terms.lovable.app/integritetspolicy";
const PRIVACY_URL = "https://solar-doc-terms.lovable.app/integritetspolicy";
const MANAGE_SUBSCRIPTION_URL = "https://apps.apple.com/account/subscriptions";
/** Android only: Google Play's subscription management page. */
const MANAGE_SUBSCRIPTION_URL_ANDROID = "https://play.google.com/store/account/subscriptions";

/** Keeps the default link on iOS/web; opens the system browser on Android. */
function handleExternalLink(event: { preventDefault: () => void }, url: string) {
  void haptic("light");
  if (!isAndroidApp()) return;
  event.preventDefault();
  void openExternalUrl(url);
}

function SettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const premium = usePremium();
  const [restoring, setRestoring] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [buying, setBuying] = useState(false);
  /** Visible, non-transient failure text — a toast alone can be missed. */
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  // StoreKit prices only — no hardcoded fallback amount or currency. The hook
  // boots StoreKit and updates when products/prices arrive after mount.
  const store = useStorePrices();
  const premiumPrice = store.premium;
  const unlockPrice = store.unlock;
  // Separated states: StoreKit still loading vs. products could not be fetched.
  // Neither is a failed payment — only `purchaseError` is.
  const priceLoading = store.diagnostics.supported && store.status === "loading";
  const priceUnavailable = store.diagnostics.supported && store.status === "unavailable";
  const priceFallback = priceLoading ? t("paywall.priceLoading") : "—";
  // Premium is buyable only when its own product has price + offer.
  const canBuyPremium = store.premiumStatus === "ready" || !store.diagnostics.supported;
  const canRetryPrices = store.canRetry;


  /** Buys the yearly subscription. Verification is always server-side. */
  async function handleBuyPremium() {
    if (buying || premium.active) return;
    void haptic("medium");
    setPurchaseError(null);
    if (!isPurchaseAvailable()) {
      setPurchaseError(t(storeTextKey(isAndroidApp(), "unavailable", "premium.unavailable")));
      toast.info(t(storeTextKey(isAndroidApp(), "unavailable", "premium.unavailable")));
      return;
    }
    setBuying(true);
    try {
      const { transactionId, purchaseToken, orderId, finish } = await purchasePremium();
      // Apple's server API needs a moment before a brand new transaction is
      // visible (seconds, in Sandbox/App Review), so retry a pending answer.
      const verifyPayload = {
        deviceId: usePurchaseStore.getState().ensureDeviceId(),
        transactionId,
        purchaseToken: purchaseToken ?? undefined,
        orderId: orderId ?? undefined,
      };
      let verified = await verifyPremium({ data: verifyPayload });
      for (const delay of [1500, 2500, 4000, 6000]) {
        if (verified.status !== "pending") break;
        await new Promise((resolve) => setTimeout(resolve, delay));
        verified = await verifyPremium({ data: verifyPayload });
      }

      if (verified.status === "active") {
        await finish();
        await queryClient.invalidateQueries({ queryKey: PREMIUM_QUERY_KEY });
        void haptic("success");
        toast.success(t("premium.activated"));
      } else if (verified.status === "pending") {
        // Unfinished on purpose: StoreKit redelivers it and the recovery hook
        // verifies it again, so a paid user never loses access.
        toast.info(t("paywall.retry"));
      } else {
        await finish();
        setPurchaseError(t("paywall.failed"));
        toast.error(t("paywall.failed"));
      }
    } catch (error) {
      const reason = error instanceof PurchaseError ? error.reason : "failed";
      console.warn("[iap] settings premium purchase failed", describePurchaseError(error));
      if (reason === "cancelled") {
        toast.info(t("paywall.cancelled"));
      } else if (reason === "unavailable") {
        setPurchaseError(t(storeTextKey(isAndroidApp(), "unavailable", "premium.unavailable")));
        toast.info(t(storeTextKey(isAndroidApp(), "unavailable", "premium.unavailable")));
      } else {
        setPurchaseError(t("paywall.failed"));
        toast.error(t("paywall.failed"));
      }
    } finally {
      setBuying(false);
    }
  }

  /**
   * Restore syncs the App Store account with StoreKit so the current
   * subscription entitlement is redelivered and re-verified server-side.
   * The one-off unlock is a consumable and is never restorable.
   */
  async function handleRestore() {
    if (restoring) return;
    void haptic("light");
    setRestoring(true);
    try {
      await refreshPurchases();
      // StoreKit redelivers the entitlement as an approved transaction. It has
      // to be verified here and now: the background recovery only runs at app
      // start and on foreground, so a foreground restore would otherwise find
      // nothing. Retry briefly because redelivery is asynchronous.
      for (const delay of [800, 1500, 2500, 4000]) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (await drainPurchaseTransactions(queryClient)) break;
      }
      await queryClient.invalidateQueries({ queryKey: PREMIUM_QUERY_KEY });
      const status = await queryClient.fetchQuery({
        queryKey: PREMIUM_QUERY_KEY,
        queryFn: () =>
          fetchPremiumStatus({
            data: { deviceId: usePurchaseStore.getState().ensureDeviceId() },
          }),
      });
      await queryClient.invalidateQueries({ queryKey: ["purchase-status"] });
      trackDetail("settings_restore", status.active ? "restored" : "nothing");
      if (status.active) toast.success(t("premium.restoredPremium"));
      else toast.info(t("premium.nothingToRestore"));
    } catch (error) {
      console.warn("[iap] restore failed", describePurchaseError(error));
      trackDetail("settings_restore", "failed");
      toast.error(t("premium.restoreFailed"));
    } finally {
      setRestoring(false);
    }
  }

  const manageUrl = isAndroidApp() ? MANAGE_SUBSCRIPTION_URL_ANDROID : MANAGE_SUBSCRIPTION_URL;

  return (
    <div className="surface-sun flex h-dvh max-h-dvh flex-col overflow-hidden">
      <main
        className="scrollbar-hidden mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3.5 overflow-y-auto overscroll-contain px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
        style={{ paddingTop: "max(var(--safe-top-min), calc(0.25rem + env(safe-area-inset-top)))" }}
      >
        <header className="flex items-center gap-3 pt-1">
          <button
            type="button"
            aria-label={t("common.back")}
            onClick={() => {
              void haptic("light");
              void navigate({ to: "/" });
            }}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-black text-brand-yellow shadow-lg shadow-brand-black/25 transition-transform active:scale-90"
          >
            <ArrowLeft className="size-4" />
          </button>
          <h1 className="text-xl font-black tracking-tight text-brand-black">
            {t("settings.title")}
          </h1>
        </header>

        {/* 1. Language — a plain row, not a highlighted card */}
        <RowGroup>
          <div className="flex min-h-11 items-center justify-between gap-3 px-3.5 py-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-brand-black">{t("settings.language")}</h2>
              <p className="mt-0.5 text-sm leading-snug text-brand-black/65">{t("settings.languageHint")}</p>
            </div>
            <div className="shrink-0">
              <LanguageSwitcher />
            </div>
          </div>
        </RowGroup>

        {/* 2. Premium — the only highlighted card */}
        <section className="flex flex-col gap-2">
          <GroupLabel>{t("settings.plansTitle")}</GroupLabel>
          <div className="glass-primary relative overflow-hidden rounded-2xl p-4 ring-2 ring-brand-black/15">
            <div className="relative z-10 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Crown className="size-5 shrink-0 text-brand-black" />
                  <h2 className="truncate text-lg font-black leading-none text-brand-black">
                    {t("paywall.premium.title")}
                  </h2>
                </div>
                {premium.active ? null : (
                  <div className="flex shrink-0 flex-col items-end">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-brand-black/60">
                      {t("settings.popular")}
                    </span>
                    <span className="whitespace-nowrap text-sm font-black tabular-nums text-brand-black">
                      {premiumPrice
                        ? t("paywall.premium.price", { price: premiumPrice })
                        : priceFallback}
                    </span>
                  </div>
                )}
              </div>
              <ul className="flex flex-col gap-1.5">
                {["calculations", "pdf", "result"].map((key) => (
                  <li key={key} className="flex items-start gap-2 text-sm text-brand-black/85">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand-black" />
                    <span>{t(`paywall.premium.includes.${key}`)}</span>
                  </li>
                ))}
              </ul>
              {premium.active ? (
                <div className="flex items-center gap-2 rounded-xl bg-brand-black/10 px-3 py-2.5">
                  <Crown className="size-4 shrink-0 text-brand-black" />
                  <span className="flex flex-col">
                    <span className="text-sm font-bold text-brand-black">{t("premium.active")}</span>
                    <span className="text-sm text-brand-black/70">{t("premium.activeHint")}</span>
                  </span>
                </div>
              ) : (
                <Button
                  disabled={buying || !canBuyPremium}
                  onClick={() => void handleBuyPremium()}
                  className="h-10 w-full text-sm font-semibold"
                >
                  {buying ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {t(storeTextKey(isAndroidApp(), "purchasing", "paywall.purchasing"))}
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
              )}
              {!premium.active && !purchaseError && priceUnavailable ? (
                <div className="flex flex-col gap-2">
                  <p role="status" className="text-sm font-semibold text-brand-black/75">
                    {t(storeTextKey(isAndroidApp(), "priceUnavailable", "paywall.priceUnavailable"))}
                  </p>
                  {canRetryPrices ? (
                    <Button variant="outline" className="h-11 w-full text-sm font-semibold" onClick={() => store.retry()}>
                      {t("common.retry")}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {!premium.active && purchaseError ? (
                <div className="flex flex-col gap-2">
                  <p role="alert" className="text-sm font-semibold text-destructive">
                    {purchaseError}
                  </p>
                  <Button
                    variant="outline"
                    className="h-11 w-full text-sm font-semibold"
                    onClick={() => {
                      setPurchaseError(null);
                      store.retry();
                    }}
                  >
                    {t("common.retry")}
                  </Button>
                </div>
              ) : null}
              {premium.active ? null : (
                <p className="text-center text-sm leading-snug text-brand-black/60">
                  {t("paywall.premium.renewal")}
                </p>
              )}
            </div>
            <div className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full border-[10px] border-brand-black/5" />
          </div>

          {/* 3. One-off unlock — toned down, no inactive button */}
          <RowGroup>
            <div className="flex flex-col gap-1 px-4 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="min-w-0 truncate text-sm font-semibold text-brand-black">
                  {t("paywall.single.title")}
                </h2>
                <span className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-brand-black">
                  {unlockPrice ?? priceFallback}
                </span>
              </div>
              <p className="text-sm leading-snug text-brand-black/65">{t("settings.singleNote")}</p>
            </div>
          </RowGroup>
        </section>

        {/* 4. Purchases and reports */}
        <RowGroup>
          <SettingsRow
            icon={restoring ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            label={t("premium.restore")}
            disabled={restoring}
            onClick={() => void handleRestore()}
          />
          <SettingsRow
            icon={<Settings2 className="size-4" />}
            label={t("premium.manage")}
            href={manageUrl}
            onLinkClick={(e) => handleExternalLink(e, manageUrl)}
          />
          <SettingsRow
            icon={<History className="size-4" />}
            label={t("settings.history")}
            onClick={() => {
              void haptic("light");
              void navigate({ to: "/historik" });
            }}
          />
        </RowGroup>

        {/* 5. About the app */}
        <section className="flex flex-col gap-2">
          <RowGroup>
            <SettingsRow
              icon={<FileText className="size-4" />}
              label={t("settings.terms")}
              href={LEGAL_URL}
              onLinkClick={(e) => handleExternalLink(e, LEGAL_URL)}
            />
            <SettingsRow
              icon={<ShieldCheck className="size-4" />}
              label={t("settings.privacy")}
              href={PRIVACY_URL}
              onLinkClick={(e) => handleExternalLink(e, PRIVACY_URL)}
            />
          </RowGroup>
          <AdPrivacyButton />
        </section>

        {/* 6. Start over and delete — last, set apart */}
        <section className="mt-2 flex flex-col gap-2 border-t border-brand-black/10 pt-4">
          <RowGroup>
            <SettingsRow
              icon={<RotateCcw className="size-4" />}
              label={confirmReset ? t("settings.resetConfirm") : t("settings.reset")}
              tone={confirmReset ? "danger" : "default"}
              onClick={() => {
                if (!confirmReset) {
                  void haptic("light");
                  setConfirmReset(true);
                  return;
                }
                void haptic("medium");
                useWizardStore.getState().reset();
                setConfirmReset(false);
                void navigate({ to: "/" });
              }}
            />
          </RowGroup>
          <p className="px-2 text-sm leading-snug text-brand-black/60">{t("settings.resetHint")}</p>
          <div className="mt-2">
            <DeleteDataButton />
          </div>
        </section>

        <footer className="pt-1 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-black/35">
            Mr. Solar Doc · v{CALCULATION_VERSION}
          </p>
        </footer>
      </main>
    </div>
  );
}

function GroupLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="px-2 text-xs font-bold uppercase tracking-widest text-brand-black/55">{children}</h2>
  );
}

/** A quiet card holding rows separated by dividers. */
function RowGroup({ children }: { children: ReactNode }) {
  return (
    <div className="shrink-0 divide-y divide-brand-black/10 overflow-hidden rounded-2xl border border-brand-black/10 bg-background/70">
      {children}
    </div>
  );
}

type SettingsRowProps = {
  icon: ReactNode;
  label: string;
  tone?: "default" | "danger";
  disabled?: boolean;
  onClick?: () => void;
  href?: string;
  onLinkClick?: (event: { preventDefault: () => void }) => void;
};

function SettingsRow({ icon, label, tone = "default", disabled, onClick, href, onLinkClick }: SettingsRowProps) {
  const color = tone === "danger" ? "text-destructive" : "text-brand-black";
  const className =
    "flex min-h-11 w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors active:bg-brand-black/5 disabled:opacity-60";
  const content = (
    <>
      <span className="flex min-w-0 items-center gap-3">
        <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${tone === "danger" ? "bg-destructive/10" : "bg-brand-yellow"} ${color}`}>
          {icon}
        </span>
        <span className={`text-sm font-semibold ${color}`}>{label}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-brand-black/35" />
    </>
  );
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onLinkClick} className={className}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={className}>
      {content}
    </button>
  );
}

/** Erases all data for this device: server receipts/stats and everything stored locally. */
function DeleteDataButton() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const erase = async () => {
    setBusy(true);
    try {
      const deviceId = usePurchaseStore.getState().deviceId;
      if (deviceId) await eraseDeviceData({ data: { deviceId } });
      useWizardStore.getState().reset();
      useCalculationStore.getState().clear();
      usePurchaseStore.setState({ deviceId: null, pending: null, tokens: {}, active: null, unclaimedUnlock: false });
      queryClient.clear();
      toast.success(t("settings.deleteDataDone"));
      void navigate({ to: "/" });
    } catch {
      toast.error(t("settings.deleteDataError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          disabled={busy}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-3.5 py-2 text-left transition-transform active:scale-[0.98]"
        >
          <span className="flex items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            </span>
            <span className="text-sm font-semibold text-destructive">
              {t("settings.deleteData")}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-destructive/50" />
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("settings.deleteDataTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("settings.deleteDataBody")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("settings.deleteDataCancel")}</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => void erase()}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {t("settings.deleteDataConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
