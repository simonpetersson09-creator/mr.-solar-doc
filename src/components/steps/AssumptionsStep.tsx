import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Coins,
  SlidersHorizontal,
  TrendingUp,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { StepShell } from "@/components/StepShell";
import { useAppLocale } from "@/hooks/use-app-locale";
import { useCalculation } from "@/hooks/use-calculation";
import { useWizardStore } from "@/state/wizard-store";
import { formatNumber } from "@/lib/format";
import { NumericField } from "@/components/NumericField";
import { maxPlausiblePricePerKwh } from "@/config/electricity-price-bounds";
import { cn } from "@/lib/utils";
import {
  MAX_CUSTOM_PRICE_CHANGE_PERCENT,
  MIN_CUSTOM_PRICE_CHANGE_PERCENT,
  MAX_PAYBACK_YEARS,
  MIN_PAYBACK_YEARS,
  type PriceScenarioId,
} from "@/config/constants";
import { haptic } from "@/services/native-service";
import { trackStepChoice } from "@/services/stats";
import type { LoadProfileClass } from "@/lib/calc/self-consumption";
import { selfConsumptionCapNoteKey } from "@/lib/self-consumption-cap-note";
import { DAILY_WEIGHTS, type HourlyProfile } from "@/lib/calc/hourly-comparison";

/** 24 bars (00–23) showing when the profile uses electricity. Display only. */
function ProfileBars({ profile, active }: { profile: HourlyProfile; active: boolean }) {
  const values = DAILY_WEIGHTS[profile];
  const max = Math.max(...values, 1);
  return (
    <span className="mt-1.5 block" aria-hidden="true">
      <span className="flex h-8 items-end gap-[2px]">
        {values.map((value, hour) => (
          <span
            key={hour}
            className={cn("flex-1 rounded-t-[2px]", active ? "bg-accent" : "bg-primary/30")}
            style={{ height: `${Math.max((value / max) * 100, 4)}%` }}
          />
        ))}
      </span>
      <span className="mt-0.5 flex justify-between text-[9px] tabular-nums opacity-60">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23</span>
      </span>
    </span>
  );
}

interface AssumptionsStepProps {
  totalSteps: number;
  onBack: () => void;
  onSubmit: () => void;
  preparationError?: string | null;
}

export function AssumptionsStep({
  totalSteps,
  onBack,
  onSubmit,
  preparationError,
}: AssumptionsStepProps) {
  const { t } = useTranslation();
  const { locale } = useAppLocale();
  const { result, outcome, market } = useCalculation();
  const [pricesOpen, setPricesOpen] = useState(false);
  const [editingPrices, setEditingPrices] = useState(false);
  const [fineTuneOpen, setFineTuneOpen] = useState(false);
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const footerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (preparationError) footerRef.current?.scrollIntoView?.({ block: "end" });
  }, [preparationError]);
  const setSelfConsumptionShare = useWizardStore((s) => s.setSelfConsumptionShare);
  const resetSelfConsumptionShare = useWizardStore((s) => s.resetSelfConsumptionShare);
  const loadProfileClass = useWizardStore((s) => s.loadProfileClass);
  const setLoadProfileClass = useWizardStore((s) => s.setLoadProfileClass);
  const setSelfConsumedValue = useWizardStore((s) => s.setSelfConsumedValue);
  const setExportValue = useWizardStore((s) => s.setExportValue);
  const paybackYears = useWizardStore((s) => s.acceptedPaybackYears);
  const setAcceptedPaybackYears = useWizardStore((s) => s.setAcceptedPaybackYears);
  const storedSelfConsumptionShare = useWizardStore((s) => s.selfConsumptionShare);
  const selfConsumptionShareIsUserSet = useWizardStore((s) => s.selfConsumptionShareIsUserSet);
  const storedSelfConsumedValue = useWizardStore((s) => s.selfConsumedValuePerKwh);
  const storedExportValue = useWizardStore((s) => s.exportValuePerKwh);
  const priceScenario = useWizardStore((s) => s.priceScenario);
  const setPriceScenario = useWizardStore((s) => s.setPriceScenario);
  const customPriceChangePercent = useWizardStore((s) => s.customPriceChangePercent);
  const setCustomPriceChangePercent = useWizardStore((s) => s.setCustomPriceChangePercent);

  const loadProfiles: { id: LoadProfileClass; label: string; help: string }[] = [
    {
      id: "evening",
      label: t("result.loadProfile.evening"),
      help: t("result.loadProfile.eveningHelp"),
    },
    { id: "mixed", label: t("result.loadProfile.mixed"), help: t("result.loadProfile.mixedHelp") },
    {
      id: "daytime",
      label: t("result.loadProfile.daytime"),
      help: t("result.loadProfile.daytimeHelp"),
    },
    { id: "even", label: t("result.loadProfile.even"), help: t("result.loadProfile.evenHelp") },
  ];

  const scenarios: { id: PriceScenarioId; label: string; rateLabel: string | null }[] = [
    { id: "flat", label: t("result.priceScenarioFlat"), rateLabel: `0 % ${t("result.perYear")}` },
    {
      id: "cautious",
      label: t("result.priceScenarioCautious"),
      rateLabel: `+1 % ${t("result.perYear")}`,
    },
    {
      id: "normal",
      label: t("result.priceScenarioNormal"),
      rateLabel: `+2 % ${t("result.perYear")}`,
    },
    { id: "high", label: t("result.priceScenarioHigh"), rateLabel: `+3 % ${t("result.perYear")}` },
    {
      id: "veryHigh",
      label: t("result.priceScenarioVeryHigh"),
      rateLabel: `+4 % ${t("result.perYear")}`,
    },
    {
      id: "extreme",
      label: t("result.priceScenarioExtreme"),
      rateLabel: `+5 % ${t("result.perYear")}`,
    },
    { id: "custom", label: t("result.priceScenarioCustom"), rateLabel: null },
  ];

  const currency = result?.economics.currency ?? market.currency;
  // Hard plausibility ceiling on the price fields: catches decimal/unit slips
  // (144 instead of 1,44) that would otherwise look like a normal result.
  const countryCode = useWizardStore((s) => s.location?.countryCode ?? null);
  const countryName = (() => {
    if (!countryCode) return null;
    try {
      return new Intl.DisplayNames([locale], { type: "region" }).of(countryCode) ?? countryCode;
    } catch {
      return countryCode;
    }
  })();
  const pricesSummary =
    storedSelfConsumedValue !== null || storedExportValue !== null
      ? t("result.userValueBadge")
      : countryName
        ? t("step5.prefilled", { country: countryName })
        : t("result.standardValueBadge");
  const maxPricePerKwh = maxPlausiblePricePerKwh(countryCode);
  // Provenance drives the wording: an automatic estimate is shown with "≈",
  // a manual choice is presented as the user's own assumption.
  const capNoteKey = result ? selfConsumptionCapNoteKey(result.presentation) : null;
  const isUserSetShare =
    result?.selfConsumptionSource === "user-override" || selfConsumptionShareIsUserSet;
  const sharePercent = result
    ? result.presentation.requestedSelfConsumptionPercent
    : Math.round(storedSelfConsumptionShare * 100);
  const selfConsumedValue =
    result?.economics.selfConsumedValuePerKwh ??
    storedSelfConsumedValue ??
    market.selfConsumedElectricityValue ??
    0;
  const exportValue =
    result?.economics.exportValuePerKwh ?? storedExportValue ?? market.exportElectricityValue ?? 0;
  const selfConsumedSource =
    result?.economics.selfConsumedValueSource ??
    (storedSelfConsumedValue === null ? "standard-value" : "user-override");
  const exportSource =
    result?.economics.exportValueSource ??
    (storedExportValue === null ? "standard-value" : "user-override");

  const priceSourceBadge = (source: "standard-value" | "user-override") => (
    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
      {source === "user-override" ? t("result.userValueBadge") : t("result.standardValueBadge")}
    </span>
  );

  // A connection smaller than the smallest supported inverter is a real-world
  // domain outcome, not a technical error: say so and block the calculation.
  const gridTooSmall = outcome?.status === "grid-too-small" ? outcome : null;

  return (
    <StepShell
      step={5}
      totalSteps={totalSteps}
      title={t("result.loadProfileQuestion")}
      subtitle={t("result.loadProfileHelp")}
      onBack={onBack}
      footer={
        <div ref={footerRef}>
          {preparationError ? (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {preparationError}
            </p>
          ) : null}
          <Button
            className="font-display h-12 w-full rounded-full text-[15px] font-bold"
            size="lg"
            disabled={Boolean(gridTooSmall) || !result}
            onClick={() => {
              if (gridTooSmall || !result) return;
              void haptic("success");
              onSubmit();
            }}
          >
            {t(preparationError ? "common.retry" : "fuse.calculate")}
            <ArrowRight className="size-4 text-accent" />
          </Button>
        </div>
      }
    >
      {gridTooSmall ? (
        <div className="flex gap-3 rounded-[28px] border border-destructive/30 bg-destructive/10 px-4 py-4">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-destructive">
              {t("result.gridTooSmallTitle")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("result.gridTooSmallBody", {
                maxKw: formatNumber(gridTooSmall.maxAcPowerKw, locale, {
                  maximumFractionDigits: 1,
                }),
                minKw: formatNumber(gridTooSmall.minimumSupportedInverterKw, locale, {
                  maximumFractionDigits: 1,
                }),
              })}
            </p>
          </div>
        </div>
      ) : null}

      <div
        className="grid grid-cols-2 gap-2"
        role="group"
        aria-label={t("result.loadProfileLabel")}
      >
        {loadProfiles.map((profile) => {
          const active = loadProfileClass === profile.id;
          return (
            <Button
              key={profile.id}
              type="button"
              variant={active ? "default" : "secondary"}
              aria-pressed={active}
              onClick={() => {
                setLoadProfileClass(profile.id);
                if (isUserSetShare) resetSelfConsumptionShare();
              }}
              className={cn(
                "block h-auto min-h-36 min-w-0 whitespace-normal rounded-2xl border px-3 py-3 text-left shadow-sm",
                active
                  ? "border-primary"
                  : "border-border bg-card text-card-foreground hover:bg-muted",
              )}
            >
              <span className="block min-h-9 text-[13px] font-bold leading-snug">
                {profile.label}
              </span>
              <span className="block min-h-8 text-[10px] font-normal leading-snug opacity-75">
                {profile.help}
              </span>
              <ProfileBars profile={profile.id} active={active} />
            </Button>
          );
        })}
      </div>
      {/* ── Card 5: payback time ── */}
      <div className="card-elevated space-y-2.5 rounded-[28px] bg-card px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Label className="text-xs font-semibold text-foreground">
              {t("step5.paybackQuestion")}
            </Label>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              {t("result.paybackSubtitle")}
            </p>
          </div>
          <span className="whitespace-nowrap font-display text-3xl font-extrabold leading-none tracking-normal text-foreground">
            {formatNumber(paybackYears, locale)}
            <span className="ml-1 text-sm font-semibold text-muted-foreground">
              {t("result.paybackYearsUnit")}
            </span>
          </span>
        </div>
        <Slider
          className="py-1.5"
          min={MIN_PAYBACK_YEARS}
          max={MAX_PAYBACK_YEARS}
          step={1}
          aria-label={t("step5.paybackQuestion")}
          value={[paybackYears]}
          onValueChange={([value]) => setAcceptedPaybackYears(value ?? MIN_PAYBACK_YEARS)}
          trackClassName="bg-muted"
          rangeClassName="bg-primary"
          thumbClassName="border-primary bg-card"
        />
        <div className="flex justify-between text-[10px] text-muted-foreground">
          <span>{t("result.paybackYears", { years: MIN_PAYBACK_YEARS })}</span>
          <span>{t("result.paybackYears", { years: MAX_PAYBACK_YEARS })}</span>
        </div>
      </div>

      {/* ── Card 3: assumed prices ── */}
      <div className="card-elevated space-y-3 rounded-[28px] bg-card px-4 py-4">
        <Button
          type="button"
          variant="ghost"
          aria-expanded={pricesOpen}
          aria-controls="step5-prices"
          onClick={() => { trackStepChoice(5, "prices_open"); setPricesOpen((open) => !open); }}
          className="h-auto w-full justify-start gap-3 whitespace-normal p-0 text-start hover:bg-transparent"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-yellow text-foreground">
            <Coins className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold">{t("step5.prices")}</span>
            <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">
              {pricesSummary}
            </span>
          </span>
          <ChevronDown
            className={cn("size-4 shrink-0 text-muted-foreground", pricesOpen && "rotate-180")}
          />
        </Button>
        {pricesOpen ? (
          <div id="step5-prices" className="space-y-3 border-t border-border pt-3">
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {t("step5.continueHint")}
            </p>
            {!editingPrices ? (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[
                    {
                      label: t("step5.buy"),
                      help: t("result.selfConsumedValueHelp"),
                      value: selfConsumedValue,
                      source: selfConsumedSource,
                    },
                    {
                      label: t("step5.sell"),
                      help: t("result.exportValueHelp"),
                      value: exportValue,
                      source: exportSource,
                    },
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl bg-muted px-3 py-3">
                      <p className="text-[11px] font-semibold">{item.label}</p>
                      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                        {item.help}
                      </p>
                      <p className="mt-1 font-display text-xl font-bold tabular-nums">
                        {formatNumber(item.value, locale, { maximumFractionDigits: 4 })}{" "}
                        <span className="text-[11px] font-normal text-muted-foreground">
                          {currency}/kWh
                        </span>
                      </p>
                      {priceSourceBadge(item.source)}
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="h-auto min-h-10 w-full whitespace-normal rounded-full text-xs"
                  onClick={() => { trackStepChoice(5, "prices_edit"); setEditingPrices(true); }}
                >
                  {t("step5.edit")}
                </Button>
              </>
            ) : (
              <>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Label htmlFor="self-value" className="text-[11px] text-muted-foreground">
                        {t("step5.buy")} ({currency}/kWh)
                      </Label>
                      {priceSourceBadge(selfConsumedSource)}
                    </div>
                    <NumericField
                      id="self-value"
                      locale={locale}
                      value={selfConsumedValue}
                      onCommit={setSelfConsumedValue}
                      min={0}
                      {...(maxPricePerKwh === null ? {} : { max: maxPricePerKwh })}
                      decimals={4}
                      className="mt-1 h-9 rounded-full border-border bg-muted text-foreground placeholder:text-muted-foreground"
                    />
                    {selfConsumedSource === "user-override" ? (
                      <Button
                        variant="ghost"
                        type="button"
                        className="mt-1 text-[11px] font-medium h-auto p-0 text-primary underline underline-offset-2"
                        onClick={() => setSelfConsumedValue(null)}
                      >
                        {t("result.resetToStandard")}
                      </Button>
                    ) : null}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Label htmlFor="export-value" className="text-[11px] text-muted-foreground">
                        {t("step5.sell")} ({currency}/kWh)
                      </Label>
                      {priceSourceBadge(exportSource)}
                    </div>
                    <NumericField
                      id="export-value"
                      locale={locale}
                      value={exportValue}
                      onCommit={setExportValue}
                      min={0}
                      {...(maxPricePerKwh === null ? {} : { max: maxPricePerKwh })}
                      decimals={4}
                      className="mt-1 h-9 rounded-full border-border bg-muted text-foreground placeholder:text-muted-foreground"
                    />
                    {exportSource === "user-override" ? (
                      <Button
                        variant="ghost"
                        type="button"
                        className="mt-1 text-[11px] font-medium h-auto p-0 text-primary underline underline-offset-2"
                        onClick={() => setExportValue(null)}
                      >
                        {t("result.resetToStandard")}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </>
            )}
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {t("result.exportValueInfo")}
            </p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{t("step5.fees")}</p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {t("result.standardValueHint")}
            </p>
          </div>
        ) : null}
      </div>

      <div className="card-elevated space-y-3 rounded-[28px] bg-card px-4 py-4">
        <Button
          type="button"
          variant="ghost"
          aria-expanded={fineTuneOpen}
          aria-controls="step5-fine-tune"
          onClick={() => { trackStepChoice(5, "finetune_open"); setFineTuneOpen((open) => !open); }}
          className="h-auto w-full justify-start gap-3 whitespace-normal p-0 text-start hover:bg-transparent"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-yellow text-foreground">
            <SlidersHorizontal className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold">
              {t("step5.fineTune")}{" "}
              <span className="font-normal text-muted-foreground">
                · {t("consumption.optional")}
              </span>
            </span>
            <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">
              {isUserSetShare ? "" : "≈ "}
              {formatNumber(sharePercent, locale)} % ·{" "}
              {t(
                isUserSetShare
                  ? "result.selfConsumptionModeManual"
                  : "result.selfConsumptionModeAuto",
              )}
            </span>
          </span>
          <ChevronDown
            className={cn("size-4 shrink-0 text-muted-foreground", fineTuneOpen && "rotate-180")}
          />
        </Button>
        {fineTuneOpen ? (
          <div id="step5-fine-tune" className="space-y-2.5 border-t border-border pt-3">
            <div className="text-center">
              <Label className="justify-center text-xs font-semibold text-muted-foreground">
                {isUserSetShare
                  ? t("result.adjustSplit")
                  : t("result.selfConsumptionEstimatedLabel")}
              </Label>
              <p
                className="font-display mt-1 text-[2.75rem] leading-tight font-extrabold tabular-nums text-foreground"
                aria-live="polite"
              >
                {isUserSetShare ? "" : "≈ "}
                {formatNumber(sharePercent, locale)}
                <span className="ml-1.5 text-xl font-bold text-muted-foreground">%</span>
              </p>
              <span className="text-[10px] font-medium text-muted-foreground">
                {t(
                  isUserSetShare
                    ? "result.selfConsumptionModeManual"
                    : "result.selfConsumptionModeAuto",
                )}
              </span>
            </div>
            <Slider
              className="py-1.5"
              min={0}
              max={100}
              step={5}
              aria-label={t("result.adjustSplit")}
              value={[sharePercent]}
              onValueChange={([value]) => setSelfConsumptionShare((value ?? 0) / 100)}
              trackClassName="bg-muted"
              rangeClassName="bg-primary"
              thumbClassName="border-primary bg-card"
            />
            <p className="text-[11px] leading-snug text-muted-foreground">
              {isUserSetShare
                ? t("result.selfConsumptionManualHelp")
                : t("result.selfConsumptionEstimatedHelp")}
            </p>
            {isUserSetShare ? (
              <>
                <Button
                  variant="ghost"
                  type="button"
                  className="text-[11px] font-medium h-auto p-0 text-primary underline underline-offset-2"
                  onClick={() => resetSelfConsumptionShare()}
                >
                  {t("result.selfConsumptionResetAuto")}
                </Button>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  {t("result.selfConsumptionManualProfileNote")}
                </p>
              </>
            ) : null}
            {capNoteKey && result ? (
              <p className="text-[11px] font-medium leading-snug text-foreground">
                {t(capNoteKey, {
                  effective: formatNumber(result.presentation.selfConsumptionPercent, locale),
                  requested: formatNumber(
                    result.presentation.requestedSelfConsumptionPercent,
                    locale,
                  ),
                })}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* ── Card 4: electricity price development scenario ── */}
      <div className="card-elevated space-y-2.5 rounded-[28px] bg-card px-4 py-4">
        <Button
          type="button"
          variant="ghost"
          aria-expanded={scenarioOpen}
          aria-controls="step5-scenario"
          onClick={() => { trackStepChoice(5, "scenario_open"); setScenarioOpen((open) => !open); }}
          className="h-auto w-full justify-start gap-3 whitespace-normal p-0 text-start hover:bg-transparent"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-yellow text-foreground">
            <TrendingUp className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold">{t("result.priceScenarioTitle")}</span>
            <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">
              {scenarios.find((scenario) => scenario.id === priceScenario)?.label} ·{" "}
              {priceScenario === "custom"
                ? `${formatNumber(customPriceChangePercent, locale)} % ${t("result.perYear")}`
                : scenarios.find((scenario) => scenario.id === priceScenario)?.rateLabel}
            </span>
          </span>
          <ChevronDown
            className={cn("size-4 shrink-0 text-muted-foreground", scenarioOpen && "rotate-180")}
          />
        </Button>
        {scenarioOpen ? (
          <div id="step5-scenario" className="space-y-2.5 border-t border-border pt-3">
            <div className="flex flex-wrap gap-1.5">
              {scenarios.map((scenario) => {
                const active = priceScenario === scenario.id;
                return (
                  <Button
                    variant="ghost"
                    key={scenario.id}
                    type="button"
                    onClick={() => setPriceScenario(scenario.id)}
                    aria-pressed={active}
                    className={cn(
                      "h-auto rounded-[10px] px-3 py-1.5 text-[11px] font-semibold transition-colors",
                      active
                        ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                        : "bg-muted text-foreground hover:bg-muted/80",
                    )}
                  >
                    {scenario.label}
                    {scenario.rateLabel ? (
                      <span
                        className={cn("ml-1 font-normal", active ? "" : "text-muted-foreground")}
                      >
                        {scenario.rateLabel}
                      </span>
                    ) : null}
                  </Button>
                );
              })}
            </div>
            {priceScenario === "custom" ? (
              <div>
                <Label htmlFor="custom-price-change" className="text-[11px] text-muted-foreground">
                  {t("result.priceScenarioCustomLabel")}
                </Label>
                <NumericField
                  id="custom-price-change"
                  locale={locale}
                  className="mt-1 h-9 rounded-full border-border bg-muted text-foreground placeholder:text-muted-foreground"
                  value={customPriceChangePercent}
                  allowNegative
                  min={MIN_CUSTOM_PRICE_CHANGE_PERCENT}
                  max={MAX_CUSTOM_PRICE_CHANGE_PERCENT}
                  decimals={2}
                  onCommit={(next) => setCustomPriceChangePercent(next ?? 0)}
                />
              </div>
            ) : null}
            <p className="text-[11px] leading-snug text-muted-foreground">
              {t("result.priceScenarioHint")}
            </p>
          </div>
        ) : null}
        <p className="text-[11px] leading-snug text-muted-foreground">{t("step5.scenarioHint")}</p>
      </div>

    </StepShell>
  );
}
