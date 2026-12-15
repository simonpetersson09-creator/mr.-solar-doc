import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { chartConsumptionIsEstimated, chartMonthlyConsumption } from "@/lib/chart-consumption";
import { panelAssumptionLines } from "@/lib/panel-assumption";
import { defaultCompassAzimuthForLatitude } from "@/lib/geo/hemisphere";
import { useEffect, useState } from "react";
import { trackDetail, trackEvent } from "@/services/stats";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ChevronDown, CircleAlert, Download, FileText, Loader2, Sun, Zap } from "lucide-react";
import i18nInstance from "@/i18n";
import { Button } from "@/components/ui/button";

import appIcon from "@/assets/mr-solar-doc-icon.png";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { MonthlyChart } from "@/components/MonthlyChart";
import { useUnlockedCalculation } from "@/hooks/use-unlocked-calculation";
import { useAppLocale } from "@/hooks/use-app-locale";
import { connectionLabelKey, formatConnectionCapacity } from "@/lib/connection-display";
import { useWizardStore } from "@/state/wizard-store";
import {
  formatCurrency,
  formatCurrencyPrecise,
  formatDate,
  formatDecimal,
  formatNumber,
} from "@/lib/format";
import { formatInverterPower } from "@/lib/inverter-display";
import {
  exportReport,
  reportLanguage,
  reportLocale,
  type ReportLabels,
} from "@/services/solar-report-service";
import { haptic, isNativePlatform } from "@/services/native-service";
import { selfConsumptionCapNoteKey } from "@/lib/self-consumption-cap-note";


/** Maps the engine's recommendation reason to a consumer-friendly i18n key. */
const REASON_KEY: Record<string, string> = {
  "profile-unknown": "result.reason.profileUnknown",
  "profile-normal": "result.reason.profileNormal",
  "profile-low-solar-season": "result.reason.profileLowSolarSeason",
  "profile-high-solar-season": "result.reason.profileHighSolarSeason",
  "profile-very-high-solar-season": "result.reason.profileVeryHighSolarSeason",
  "grid-limit": "result.reason.gridLimit",
  "minimum-size": "result.reason.minimumSize",
  "maximum-size": "result.reason.maximumSize",
};

export const Route = createFileRoute("/resultat")({
  head: () => ({
    meta: [
      { title: i18nInstance.t("meta.result.title") },
      { name: "description", content: i18nInstance.t("meta.result.description") },
      { property: "og:title", content: i18nInstance.t("meta.result.title") },
      { property: "og:description", content: i18nInstance.t("meta.result.ogDescription") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResultPage,
});

function ResultPage() {
  const { t, i18n } = useTranslation();
  const { locale } = useAppLocale();
  // Paid content only: the server returns a snapshot exclusively for unlocked
  // calculations, so a direct visit or refresh can never reveal the result.
  const { result, snapshot, market, isLoading, unlocked, revisionsLeft } = useUnlockedCalculation();
  const reset = useWizardStore((s) => s.reset);
  const setCurrentStep = useWizardStore((s) => s.setCurrentStep);
  const navigate = useNavigate();
  const [showDetails, setShowDetails] = useState(false);
  const wizardPaybackYears = useWizardStore((s) => s.acceptedPaybackYears);
  const paybackYears = snapshot?.assumptions.acceptedPaybackYears ?? wizardPaybackYears;
const [exporting, setExporting] = useState(false);
const [exportError, setExportError] = useState(false);
  // Sandboxed preview: downloads and popups are dropped, so the finished report
  // is rendered in-app instead of silently disappearing.
  const [reportUrl, setReportUrl] = useState<string | null>(null);
  // Anonymous funnel stat: a paid result was actually shown.
  const resultShown = Boolean(unlocked && result);
  useEffect(() => { if (resultShown) trackEvent("result_view"); }, [resultShown]);
const [showInvestmentInfo, setShowInvestmentInfo] = useState(false);
  const [showSystemSizeInfo, setShowSystemSizeInfo] = useState(false);
  
  

  const shortMonths = i18n.t("months.short", { returnObjects: true }) as string[];

  if (isLoading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 surface-sun px-6 text-center">
        <Loader2 className="size-5 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      </div>
    );
  }

  if (!result || !unlocked) {
    // No result at all is a missing-data state, not a paywall. Showing the
    // locked copy here made users think they had to pay again.
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 surface-sun px-6 text-center">
        <p className="text-muted-foreground">
          {result ? t("result.locked") : t("result.noCalculation")}
        </p>
        <Button asChild>
          <Link to="/">{t("common.startOver")}</Link>
        </Button>
      </div>
    );
  }


  const rationale = t(REASON_KEY[result.recommendationReason] ?? "result.reason.profileNormal");
  const capNoteKey = selfConsumptionCapNoteKey(result.presentation);
  const roofDirectionDegrees = result.resource.orientationAssumed
    ? defaultCompassAzimuthForLatitude(result.location.latitude)
    : result.resource.azimuthDegrees ?? ({
        south: 180, southeast: 135, southwest: 225, east: 90, west: 270, unknown: null,
      }[result.resource.orientation]);

  const handleExport = async () => {
    setExporting(true);
    setExportError(false);
    try {
      // The PDF renderer draws glyphs without complex-script shaping, so a Hindi
      // report would come out reordered. Those languages get an English report
      // instead of malformed text; every other language is unchanged.
      const rt = i18n.getFixedT(reportLanguage(i18n.language));
      // Formatting locale of the report: same numbers, but never a right-to-left
      // locale in an English fallback report (see reportLocale).
      const reportLoc = reportLocale(locale, i18n.language);
      const reportRationale = rt(REASON_KEY[result.recommendationReason] ?? "result.reason.profileNormal");
      const reportClippingNote = !result.clipping.applicable
        ? null
        : result.clipping.modelled
          ? rt("result.clippingModelledNote", {
              loss: formatNumber(result.clipping.lossShare * 100, reportLoc, { maximumFractionDigits: 1 }),
              source: result.clipping.dataSource ?? "PVGIS",
              year: String(result.clipping.year ?? ""),
            })
          : rt("result.clippingNotModelledNote");
      const reportBindingLimitLabel = rt(
        result.pvLimitBinding === "busbar-rule"
          ? "result.bindingBusbar"
          : result.pvLimitBinding === "capacity-share"
            ? "result.bindingCapacityShare"
            : result.pvLimitBinding === "connection-capacity"
              ? connectionLabelKey(result.connection)
              : "result.bindingPvRule",
      );
      const labels: ReportLabels = {
        title: rt("report.title"),
        appName: rt("app.name"),
        summary: rt("report.summary"),
        technical: rt("report.technical"),
        economicSummary: rt("report.economicSummary"),
        sizing: rt("report.sizing"),
        production: rt("report.production"),
        consumption: rt("report.consumption"),
        economics: rt("report.economics"),
        assumptions: rt("report.assumptions"),
        disclaimer: rt("report.disclaimer"),
        generated: rt("report.generated"),
        months: rt("months.short", { returnObjects: true }) as string[],
        rationale: reportRationale,
        coverageNote: rt("result.coverageNote"),
        paybackNote: `${rt("result.paybackInfo")} ${rt("result.maxInvestmentNote")}`,
        quoteNote: rt("result.quoteNote"),
        // Standard (schablon) adjustment of the modelled share — never presented
        // as measured consumption or an hourly simulation.
        loadProfile: {
          label: rt("result.loadProfileLabel"),
          value: rt(`result.loadProfile.${result.loadProfileClass ?? "mixed"}`),
          note: rt("result.loadProfileNote"),
        },
        // Same mode wording as step 5 and the result screen, so the PDF cannot
        // disagree with what the customer saw on screen.
        selfConsumptionMode: {
          label: rt("result.selfConsumptionModeLabel"),
          value:
            result.selfConsumptionSource === "user-override"
              ? rt("result.selfConsumptionModeManual")
              : rt("result.selfConsumptionModeAuto"),
          note:
            result.selfConsumptionSource === "user-override"
              ? rt("result.selfConsumptionManualProfileNote")
              : null,
        },
        // The wording follows the binding limit: a monthly limit from a
        // generated profile is model-dependent, not a certain household limit.
        selfConsumptionCappedNote: capNoteKey
          ? rt(capNoteKey, {
              effective: formatNumber(result.presentation.selfConsumptionPercent, reportLoc),
              requested: formatNumber(result.presentation.requestedSelfConsumptionPercent, reportLoc),
            })
          : null,
        clippingNote: reportClippingNote,
        shadingNote: rt("result.shadingNotIncludedNote"),

        consumptionSource: rt(
          `result.consumptionSource.${result.consumption.inputType ?? "annual-only"}`,
        ),
        consumptionShape: result.consumption.shape
          ? rt(`result.consumptionShape.${result.consumption.shape}`)
          : null,
        chartProduction: rt("report.chartProduction"),
        chartConsumption: rt("report.chartConsumption"),
origin: rt("report.origin", { returnObjects: true }) as ReportLabels["origin"],
        fields: {
          ...(rt("report.fields", { returnObjects: true }) as ReportLabels["fields"]),
          installedDc: rt("result.recommendedArray"),
          panelPower: rt("resultDetails.powerPerPanel"),
          inverter: rt("resultDetails.inverterPower"),
          oversizing: rt("resultDetails.panelsVsInverter"),
          maxAc: rt("fuse.maxAc"),
          priceChange: rt("result.priceScenarioAssumption"),
          selfConsumedValueRate: rt("resultDetails.electricityPurchasePrice"),
          exportValueRate: rt("resultDetails.electricitySalePrice"),
        },
        economicsRequiresPrice: rt("result.economicsRequiresPrice"),
        economicsRequiresPriceShort: rt("result.economicsRequiresPriceShort"),
        gridUnverifiedTitle: rt("result.gridUnverifiedTitle"),
        gridUnverifiedWarning: rt("result.gridUnverifiedWarning"),
        pvLimitLabel: rt("resultDetails.pvLimit"),
        bindingLimitLabel: rt("resultDetails.limitSetBy"),
        bindingLimitValue: reportBindingLimitLabel,
        limitReason: result.notes.includes("limited-by-pv-rule")
          ? result.pvLimitBinding === "busbar-rule"
            ? rt("result.reasonBusbarLimit")
            : rt("result.reasonPvRuleLimit")
          : null,
        simplifiedProcessNote:
          result.aboveSimplifiedProcessLimit && result.simplifiedProcessLimitKw
            ? rt("result.simplifiedProcessNote", {
                limit: formatDecimal(result.simplifiedProcessLimitKw, reportLoc),
              })
            : null,
        panelAssumptionTitle: result.busbarBasis ? rt("result.panelAssumption.title") : null,
        panelAssumptionLines: panelAssumptionLines(result.busbarBasis, rt, reportLoc),
        installerChecklistTitle: rt("report.installerChecklistTitle"),
        installerChecklistItems: rt("report.installerChecklistItems", {
          returnObjects: true,
        }) as string[],
        sensitivity: rt("sensitivity", { returnObjects: true }) as NonNullable<
          ReportLabels["sensitivity"]
        >,
        azimuthHint: rt("resultDetails.azimuth"),
        solarPanelCountLabel: rt("resultDetails.solarPanelCount"),
        estimatedBadge: rt("result.estimatedBadge"),
        extras: rt("reportExtras", { returnObjects: true }) as NonNullable<
          ReportLabels["extras"]
        >,
        faqTitle: rt("report.faqTitle"),
        faqItems: rt("report.faqItems", { returnObjects: true }) as ReportLabels["faqItems"],
      };
      const outcome = await exportReport({ result, labels, locale: reportLoc });
      trackEvent("report_open");
      if (outcome.status === "blocked") setReportUrl(outcome.url);
      void haptic("success");
    } catch {
      trackDetail("error_shown", "report_export_failed");
      setExportError(true);
      void haptic("error");
    } finally {
      setExporting(false);
    }
  };

  const currency = result.economics.currency;
  const p = result.presentation;
  const selfConsumptionIsUserSet = result.selfConsumptionSource === "user-override";
  // null !== 0: a missing price is never shown as a number.
  const availability = result.economics.availability;
  const selfConsumedMissing = availability.selfConsumedValue === "missing";
  const exportMissing = availability.exportValue === "missing";
  // S5: the engine decides; the UI never re-derives economic completeness.
  const economicValuesMissing = result.economicsStatus === "incomplete";
  // S6: grid knowledge level travels with the result, from step 4 to the PDF.
  // profileConfirmed is true once the user presses "I have checked the grid
  // details" in step 4, so the warning disappears after confirmation — not just
  // for intrinsically-verified countries.
  const gridUnverified = !result.grid.profileConfirmed;
  const bindingLimitLabel = t(
    result.pvLimitBinding === "busbar-rule"
      ? "result.bindingBusbar"
      : result.pvLimitBinding === "capacity-share"
        ? "result.bindingCapacityShare"
        : result.pvLimitBinding === "connection-capacity"
          ? connectionLabelKey(result.connection)
          : "result.bindingPvRule",
  );
  const gridStatusLabel = t(
    result.grid.profileStatus === "verified"
      ? "result.gridProfileStatusVerified"
      : result.grid.profileStatus === "generic"
        ? "result.gridProfileStatusGeneric"
        : "result.gridProfileStatusUnsupported",
  );


  return (
<div className="flex h-dvh max-h-dvh flex-col overflow-hidden surface-light">
      <main className="scrollbar-hidden mx-auto w-full max-w-lg flex-1 space-y-4 overflow-y-auto overflow-x-hidden overscroll-contain px-5 pt-safe pb-5">
        <header className="flex items-center gap-3 pt-3">
          <Button
            type="button"
            onClick={() => {
              void haptic("light");
              setCurrentStep(5);
              void navigate({ to: "/" });
            }}
            aria-label={t("common.back")}
            variant="outline"
            size="icon"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-secondary"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-muted-foreground">Mr. Solar Doc</p>
            <h1 className="font-display text-[27px] leading-tight font-semibold tracking-normal text-foreground">{t("result.title")}</h1>
          </div>
          <img src={appIcon} alt="" className="size-9 shrink-0 object-contain" />
        </header>

        {revisionsLeft > 0 ? (
          <p className="text-center text-[11px] leading-relaxed text-foreground/60">
            {t("result.revisionsLeft", { left: revisionsLeft })}
          </p>
        ) : null}

        {gridUnverified ? (
          <div className="flex items-start gap-2 rounded-2xl border border-accent/40 bg-accent/10 p-3 text-[11px] leading-relaxed text-foreground/80">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-accent" />
            <span>
              <span className="font-semibold">{t("result.gridUnverifiedTitle")}. </span>
              {t("result.gridUnverifiedWarning")}
            </span>
          </div>
        ) : null}
        {/* Group: the system */}
        <p className="px-1 text-[11px] font-semibold tracking-normal text-muted-foreground uppercase">
          {t("result.groupSystem")}
        </p>
        {/* 1. Recommendation */}
<section className="border-y border-border py-5">
          <div className="relative">
            <Button
              type="button"
              onClick={() => setShowSystemSizeInfo((open) => !open)}
              variant="ghost"
              size="icon"
              aria-label={t("result.systemSizeInfoLabel")}
              aria-expanded={showSystemSizeInfo}
              className="absolute top-0 right-0 flex size-6 items-center justify-center rounded-full text-foreground/80 transition-colors hover:text-foreground"
            >
              <CircleAlert className="size-3.5" />
            </Button>
            <h2 className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-foreground">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-yellow"><Sun className="size-4" /></span> {t("result.recommendedArray")}
            </h2>
            {showSystemSizeInfo ? (
              <p className="mt-2 rounded-xl border border-border bg-muted/50 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
                {t("result.systemSizeInfo")}
              </p>
            ) : null}
            <div className="mt-2.5 py-3 text-center">
              <p className="mt-0.5 font-display text-[44px] leading-tight font-semibold tracking-normal text-foreground tabular-nums">
                <AnimatedNumber
                  value={result.installedKwp}
                  format={(v) => formatDecimal(v, locale)}
                />{" "}
                <span className="text-base font-medium text-muted-foreground">{t("common.kwp")}</span>
              </p>


            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div className="border-t border-border py-3 text-center">
                <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold tracking-normal text-muted-foreground uppercase">
                  <Zap className="size-3" /> {t("result.recommendedInverter")}
                </p>
                <p className="mt-0.5 text-lg font-bold text-foreground tabular-nums">
                  {formatInverterPower(result, locale)}
                </p>
              </div>
              <div className="border-t border-border py-3 text-center">
                <p className="text-[11px] font-semibold tracking-normal text-muted-foreground uppercase">
                  {t("result.annualProduction")}
                </p>
                <p className="mt-0.5 text-lg font-bold text-foreground tabular-nums">
                  <AnimatedNumber
                    value={p.annualProductionKwh}
                    format={(v) => formatNumber(v, locale)}
                  />{" "}
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    kWh{t("common.perYear")}
                  </span>
                </p>
              </div>
            </div>

            <p className="mt-3 text-center text-sm font-bold text-foreground">
              <AnimatedNumber
                value={p.productionCoveragePercent}
                format={(v) => t("result.coverage", { percent: formatNumber(v, locale) })}
              />
            </p>
            <p className="mt-1 text-center text-[11px] leading-relaxed text-muted-foreground">
              {t("result.coverageNote")}
            </p>


            {result.notes.includes("minimum-system-size") ? (
              <p className="mt-1.5 text-center text-[11px] text-muted-foreground">{t("result.minimumSizeNote")}</p>
            ) : null}
            {result.notes.includes("consumption-below-minimum") ? (
              <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
                {t("result.consumptionTooLowNote")}
              </p>
            ) : null}
            {result.notes.includes("limited-by-pv-rule") ? (
              <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
                {result.pvLimitBinding === "busbar-rule"
                  ? t("result.reasonBusbarLimit")
                  : t("result.reasonPvRuleLimit")}
              </p>
            ) : null}
            {result.busbarBasis ? (
              <div className="mt-2.5 space-y-1 rounded-2xl bg-muted/50 px-3 py-2 text-left">
                <p className="text-[11px] font-semibold text-foreground">
                  {t("result.panelAssumption.title")}
                </p>
                {panelAssumptionLines(result.busbarBasis, t, locale).map((line) => (
                  <p key={line} className="text-[11px] leading-relaxed text-muted-foreground">
                    {line}
                  </p>
                ))}
              </div>
            ) : null}
            {result.aboveSimplifiedProcessLimit && result.simplifiedProcessLimitKw ? (
              <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
                {t("result.simplifiedProcessNote", {
                  limit: formatDecimal(result.simplifiedProcessLimitKw, locale),
                })}
              </p>
            ) : null}


          </div>
        </section>

{/* 2. Production */}
        <section className="border-t border-border py-4 text-foreground">
          <h2 className="mb-3 text-center text-sm font-semibold text-foreground">
            {t("result.sectionProduction")}
          </h2>
          {chartConsumptionIsEstimated(result) ? (
            <p className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-normal text-foreground/80">
                {t("result.estimatedBadge")}
              </span>
              {t("result.estimatedConsumptionNote")}
            </p>
          ) : null}
          <MonthlyChart
            values={result.monthlyProductionKwh}
            labels={shortMonths}
            locale={locale}
            comparison={chartMonthlyConsumption(result)}
            productionLabel={t("result.chartProduction")}
            comparisonLabel={t("result.chartConsumption")}
          />

        </section>

{/* Group: economics */}
        <p className="px-1 text-[11px] font-semibold tracking-normal text-muted-foreground uppercase">
          {t("result.groupEconomy")}
        </p>
{/* 3. What you get out of it — plain numbers, no controls */}
        <section className="space-y-2.5 border-t border-border py-4 text-foreground">
          <h2 className="text-center text-sm font-semibold text-foreground">
            {t("result.sectionEconomy")}
          </h2>

          <div className="py-3 text-center">
            <p className="text-[11px] font-semibold tracking-normal text-muted-foreground uppercase">
              {t("result.annualSavings")}
            </p>
            <p className="mt-0.5 font-display text-3xl font-semibold tracking-normal text-foreground tabular-nums">
              {economicValuesMissing ? (
                "–"
              ) : (
                <AnimatedNumber
                  value={p.annualSavings}
                  format={(v) => formatCurrency(v, locale, currency)}
                />
              )}{" "}
              <span className="text-[11px] font-semibold text-muted-foreground">{t("result.perYear")}</span>
            </p>
          </div>


          <dl className="grid grid-cols-2 gap-2">
            <div className="border-t border-border py-3 text-center">
              <dt className="text-[11px] font-semibold tracking-normal text-muted-foreground uppercase">
                {t("result.selfConsumption")}
              </dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground tabular-nums">
                {selfConsumedMissing ? (
                  "–"
                ) : (
                  <AnimatedNumber
                    value={p.selfConsumptionValue}
                    format={(v) => formatCurrency(v, locale, currency)}
                  />
                )}
              </dd>
              <dd className="text-[11px] text-muted-foreground">
                {selfConsumptionIsUserSet ? "" : "\u2248 "}
                {formatNumber(p.selfConsumptionPercent, locale)} % ·{" "}
                {formatNumber(p.selfConsumptionKwh, locale)} kWh
              </dd>
              {selfConsumptionIsUserSet ? (
                <dd className="text-[10px] text-muted-foreground">
                  {t("result.selfConsumptionModeManual")}
                </dd>
              ) : null}
              {selfConsumptionIsUserSet ? (
                <dd className="text-[10px] text-muted-foreground">
                  {t("result.selfConsumptionManualProfileNote")}
                </dd>
              ) : null}
              {capNoteKey ? (
                <dd className="mt-1 text-[10px] leading-snug text-muted-foreground">
                  {t(capNoteKey, {
                    effective: formatNumber(p.selfConsumptionPercent, locale),
                    requested: formatNumber(p.requestedSelfConsumptionPercent, locale),
                  })}
                </dd>
              ) : null}

            </div>
            <div className="border-t border-border py-3 text-center">
              <dt className="text-[11px] font-semibold tracking-normal text-muted-foreground uppercase">
                {t("result.exported")}
              </dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground tabular-nums">
                {exportMissing ? (
                  "–"
                ) : (
                  <AnimatedNumber
                    value={p.exportValue}
                    format={(v) => formatCurrency(v, locale, currency)}
                  />
                )}
              </dd>
              <dd className="text-[11px] text-muted-foreground">
                {formatNumber(p.exportPercent, locale)} % · {formatNumber(p.exportedKwh, locale)} kWh
              </dd>
            </div>
          </dl>


          {economicValuesMissing ? (
            <p className="rounded-xl border border-border bg-muted/50 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
              {t("result.economicsRequiresPrice")}
            </p>
          ) : null}
          {selfConsumedMissing || exportMissing ? (
            <div className="space-y-1.5 rounded-xl border border-border bg-muted/50 p-2.5 text-[11px] text-muted-foreground">
              {selfConsumedMissing ? <p>{t("result.missingSelfConsumedValue")}</p> : null}
              {exportMissing ? <p>{t("result.missingExportValue")}</p> : null}
            </div>
          ) : null}

          
        </section>

{/* 4. Max justifiable investment — its own hero card */}
<section className="relative border-y border-border bg-accent/15 px-3 py-5 text-foreground">
          <Button
            type="button"
            onClick={() => setShowInvestmentInfo((open) => !open)}
            variant="ghost"
            size="icon"
            aria-label={t("result.investmentLevelInfoLabel")}
            aria-expanded={showInvestmentInfo}
            className="absolute top-3 right-3 flex size-6 items-center justify-center rounded-full text-foreground/80 transition-colors hover:text-foreground"
          >
            <CircleAlert className="size-3.5" />
          </Button>
<h2 className="text-center text-sm font-semibold text-foreground">
            {t("result.investmentLevelTitle")}
          </h2>
          {showInvestmentInfo ? (
            <p className="mt-2 rounded-xl border border-border bg-muted/50 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
              {t("result.investmentLevelInfo")}
            </p>
          ) : null}
          <p className="mt-0.5 text-center text-[11px] text-muted-foreground">
            {t("result.investmentLevelBasis", {
              years: formatNumber(paybackYears, locale),
            })}
          </p>

          {economicValuesMissing ? (
            <p className="mt-1.5 text-center text-[11px] leading-relaxed text-muted-foreground">
              {t("result.missingMarketValues")}
            </p>
          ) : (
            <p className="mt-1.5 text-center font-display text-3xl font-semibold tracking-normal text-foreground">
              <AnimatedNumber
                value={result.investment.maxInvestmentRounded}
                format={(v) =>
                  t("result.maxInvestmentApprox", {
                    amount: formatCurrency(v, locale, currency),
                  })
                }
              />
            </p>
          )}


          {!economicValuesMissing && result.investmentScenarios.length > 1 ? (
            <div className="mt-3 border-t border-border pt-3">
              <h3 className="text-center text-[12px] font-semibold text-foreground">
                {t("result.paybackScenariosTitle")}
              </h3>
              <dl className="mt-2 space-y-1">
                {result.investmentScenarios.map((scenario) => (
                  <div
                    key={scenario.paybackYears}
                    className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[12px] ${
                      scenario.selected
                        ? "bg-accent/25 font-semibold text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    <dt>
                      {t("result.paybackYears", {
                        years: formatNumber(scenario.paybackYears, locale),
                      })}
                      {scenario.selected ? ` · ${t("result.paybackScenarioSelected")}` : ""}
                    </dt>
                    <dd className="tabular-nums">
                      {formatCurrency(scenario.maxInvestmentRounded, locale, currency)}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-center text-[11px] leading-relaxed text-muted-foreground">
                {t("result.paybackScenariosHelp")}
              </p>
            </div>
          ) : null}
        </section>

{!economicValuesMissing && result.installedKwp > 0 ? (
  <section className="border-t border-border py-4 text-center text-foreground">
    <p className="text-[11px] font-semibold tracking-normal text-muted-foreground uppercase">
      {t("result.investmentPerKwLabel")}
    </p>
    <p className="mt-0.5 font-display text-[27px] font-semibold tracking-normal text-foreground tabular-nums">
      {formatCurrency(
        Math.round(result.investment.maxInvestmentRounded / result.installedKwp),
        locale,
        currency,
      )}{" "}
      <span className="text-[11px] font-semibold text-muted-foreground">/kWp</span>
    </p>
    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
      {t("result.investmentPerKwHelp")}
    </p>

  </section>
) : null}








        {/* Group: details */}
        <p className="px-1 text-[11px] font-semibold tracking-normal text-muted-foreground uppercase">
          {t("result.groupDetails")}
        </p>
        {/* 6. Technical details */}
        <div className="overflow-hidden border-y border-border bg-card text-card-foreground">
          <Button
            type="button"
            variant="ghost"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((open) => !open)}
            className="flex h-auto w-full items-center justify-between gap-3 whitespace-normal rounded-none px-3.5 py-4 text-left text-sm font-medium text-foreground"
          >
            {showDetails ? t("result.hideCalculation") : t("result.showCalculation")}
            <ChevronDown
              className={`size-4 transition-transform ${showDetails ? "rotate-180" : ""}`}
            />
          </Button>
          {showDetails ? (
            <div className="border-t border-border">
              <h3 className="border-y border-border bg-muted/50 px-3.5 py-2 text-[11px] font-semibold text-muted-foreground">{t("steps.roof")}</h3>
              <dl className="divide-y divide-border text-sm">
              {[
                {
                  label: t("report.fields.orientation"),
                  hint: t("resultDetails.azimuth"),
                  value: roofDirectionDegrees != null ? `${formatNumber(roofDirectionDegrees, locale)}°` : "–",
                  assumed: result.resource.orientationAssumed,
                },
                {
                  label: t("report.fields.tilt"),
                  value: result.resource.tiltDegrees != null
                    ? `${formatNumber(result.resource.tiltDegrees, locale)}°`
                    : "–",
                  assumed: result.resource.tiltAssumed,
                },
              ].map(({ label, value, assumed, hint }) => (
                <div key={label} className="flex justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-medium text-foreground">
                    {value}
                    {hint ? (
                      <span className="block text-[10px] font-normal text-muted-foreground">
                        {hint}
                      </span>
                    ) : null}
                    <span className="block text-[10px] font-normal text-muted-foreground">
                      {t(assumed ? "report.origin.assumed" : "report.origin.user")}
                    </span>
                  </dd>
                </div>
              ))}
                <div className="flex justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted-foreground">{t("result.specificYield")}</dt>
                  <dd className="text-right font-medium text-foreground">{formatNumber(result.resource.annualKwhPerKwp, locale)} {t("units.kwhPerKwp")}</dd>
                </div>
              </dl>
              {[
                { title: t("result.groupSystem"), rows: [
                [t("result.recommendedArray"), `${formatDecimal(result.installedKwp, locale)} kWp`],
                [t("resultDetails.solarPanelCount"), formatNumber(result.panelCount, locale)],
                [t("resultDetails.powerPerPanel"), `${formatNumber(result.panelPowerKwp * 1000, locale)} Wp`],
                [t("resultDetails.inverterPower"), formatInverterPower(result, locale)],
                [t("resultDetails.panelsVsInverter"), `${result.oversizingPercent > 0 ? "+" : ""}${formatDecimal(result.oversizingPercent, locale)} %`],
                ] },
                { title: t("steps.consumption"), rows: [
                [
                  t("result.annualConsumption"),
                  `${formatNumber(p.annualConsumptionKwh, locale)} kWh`,
                ],
                ...(result.consumption.shape
                  ? [
                      [
                        t("resultDetails.annualDistribution"),
                        t(result.consumption.shape === "default" ? "resultDetails.locationEstimate" : `result.consumptionShape.${result.consumption.shape}`),
                      ] as [string, string],
                    ]
                  : []),
                ...(result.consumptionProfile.hasMonthlyData
                  ? [
                      [
                        t("result.summerShare"),
                        `${formatNumber(result.consumptionProfile.summerConsumptionShare * 100, locale)} %`,
                      ] as [string, string],
                    ]
                  : []),
                ] },
                { title: t("fuse.grid.section"), rows: [
                [
                  t(connectionLabelKey(result.connection)),
                  formatConnectionCapacity(result.connection, locale) ??
                    `${result.mainFuseAmp ?? "-"} A`,
                ],
                [
                  t("result.gridConnection"),
                  t("result.gridConnectionValue", {
                    voltage: result.grid.voltageV,
                    phases: result.grid.phases,
                  }),
                ],
                [t("result.gridProfileStatusLabel"), gridStatusLabel],
                ...(formatDecimal(p.maxAcPowerKw, locale) !== formatDecimal(result.pvPowerLimitKw, locale)
                  ? [[t("fuse.maxAc"), `${formatDecimal(p.maxAcPowerKw, locale)} kW`]]
                  : []),
                [
                  t("resultDetails.pvLimit"),
                  `${formatDecimal(result.pvPowerLimitKw, locale)} kW`,
                ],
                [t("resultDetails.limitSetBy"), bindingLimitLabel],
                ] },
                { title: t("result.groupEconomy"), rows: [
                [
                  t("resultDetails.electricityPurchasePrice"),
                  selfConsumedMissing
                    ? "–"
                    : `${formatCurrencyPrecise(result.economics.selfConsumedValuePerKwh, locale, currency)}/kWh`,
                ],
                [
                  t("resultDetails.electricitySalePrice"),
                  exportMissing
                    ? "–"
                    : `${formatCurrencyPrecise(result.economics.exportValuePerKwh, locale, currency)}/kWh`,
                ],
                [
                  t("result.priceScenarioAssumption"),
                  `${result.lifetime.annualPriceChangeRate >= 0 ? "+" : ""}${formatDecimal(result.lifetime.annualPriceChangeRate * 100, locale, 1)} %${t("common.perYear")}`,
                ],
                [
                  t("resultDetails.annualDegradation"),
                  `−${formatDecimal(result.lifetime.annualDegradationRate * 100, locale, 1)} %${t("common.perYear")}`,
                ],
                ] },
                { title: t("report.assumptions"), rows: [
                [t("resultDetails.calculationPeriod"), t("units.years", { count: result.lifetime.periodYears })],
                [t("result.dataSource"), result.resource.dataSource],
                [t("result.calculatedAt"), formatDate(result.calculatedAt, locale)],
                [t("result.currency"), `${currency} · ${market.countryCode}`],
                ] },
              ].map(({ title, rows }) => (
                <section key={title}>
                  <h3 className="border-y border-border bg-muted/50 px-3.5 py-2 text-[11px] font-semibold text-muted-foreground">{title}</h3>
                  <dl className="divide-y divide-border text-sm">
                    {rows.map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-4 px-3.5 py-2.5">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="text-right font-medium text-foreground">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {(title === t("result.groupSystem") ? ["result.inverterSizingNote"]
                    : title === t("steps.consumption") ? ["result.selfConsumptionInfo"]
                    : title === t("fuse.grid.section") ? ["result.fuseLimitInfo"]
                    : title === t("result.groupEconomy") ? ["result.priceExplainer", "result.paybackInfo"]
                    : []).map((key) => (
                      <p key={key} className="px-3.5 py-2.5 text-[11px] text-muted-foreground">{t(key)}</p>
                    ))}
                </section>
              ))}
            </div>
          ) : null}
        </div>




        {exportError ? <p className="text-sm text-destructive">{t("result.pdfError")}</p> : null}

        {/* Preview fallback: the report itself, rendered in-app as a data: URL.
            The embedded viewer carries its own download control; a top-level
            link to a data: URL is blocked by the browser, so none is offered. */}
        {reportUrl ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
            <iframe src={reportUrl} title={t("result.downloadPdf")} className="h-[70vh] w-full" />
          </div>
        ) : null}


{/* Actions — in the scroll flow at the very bottom */}
        <div className="pb-safe flex flex-col gap-2 pt-2">
          {/* Same notice as before the purchase, for anyone who already has access. */}
          {reportLanguage(i18n.language) !== i18n.language ? (
            <p className="text-center text-xs text-muted-foreground">
              {t("paywall.reportInEnglish")}
            </p>
          ) : null}

          <Button
            size="lg"
            variant="outline"
            className="w-full"
            asChild
            onClick={() => reset()}
          >
            <Link to="/">{t("common.startOver")}</Link>
          </Button>


        </div>
      </main>
      <footer className="shrink-0 border-t border-border bg-background px-5 pt-3 pb-safe">
        <div className="mx-auto w-full max-w-lg">
          <Button
            className="h-11 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
            size="lg"
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            {exporting ? (
              <>
                <Loader2 className="size-4 animate-spin" /> {t("result.generatingPdf")}
              </>
            ) : (
              <>
                {isNativePlatform() ? (
                  <><FileText className="size-4" /> {t("resultDetails.openReport")}</>
                ) : (
                  <><Download className="size-4" /> {t("result.downloadPdf")}</>
                )}
              </>
            )}
          </Button>
        </div>
      </footer>
    </div>
  );
}
