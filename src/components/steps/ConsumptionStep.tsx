import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, BarChart3, Building2, CalendarRange, CheckCircle2, ChevronDown, ChevronRight, FileUp, Home, HousePlug, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StepShell } from "@/components/StepShell";
import { ConsumptionShapePicker } from "@/components/ConsumptionShapePicker";
import { getMarketConfig } from "@/config/markets";
import type { ConsumptionShape } from "@/lib/calc/consumption-shape";
import { estimateMonthlyConsumption } from "@/lib/calc/consumption-shape";
import { useAppLocale } from "@/hooks/use-app-locale";
import { formatNumber, parseLocaleNumber } from "@/lib/format";
import { sanitizeNumericInput } from "@/lib/numeric-input";
import { sumMonthly } from "@/lib/calc/energy-production";
import { useWizardStore } from "@/state/wizard-store";
import { haptic } from "@/services/native-service";
import { editedConsumptionOrigin, isEstimatedConsumption } from "@/lib/consumption-provenance";
import { MAX_PLAUSIBLE_ANNUAL_CONSUMPTION_KWH } from "@/lib/calc/validation";
import { parseConsumptionText, type ParsedConsumption } from "@/lib/parse-consumption-document";
import type { ConsumptionInputType } from "@/lib/calc/consumption-shape";

interface ConsumptionStepProps {
  totalSteps: number;
  onBack: () => void;
  onNext: () => void;
}

const MIN_ANNUAL_KWH = 100;
/** Rough typical yearly use, for people without their bill at hand. */
const CONSUMPTION_PRESETS = [
  { key: "apartment", kwh: 3000, Icon: Building2 },
  { key: "house", kwh: 15000, Icon: Home },
  { key: "electricHeating", kwh: 20000, Icon: HousePlug },
] as const;
/** Same upper bound as the calculation engine, so a valid import is never silently rejected. */
const MAX_ANNUAL_KWH = MAX_PLAUSIBLE_ANNUAL_CONSUMPTION_KWH;

export function ConsumptionStep({ totalSteps, onBack, onNext }: ConsumptionStepProps) {
  const { t, i18n } = useTranslation();
  const { locale } = useAppLocale();
  const storedAnnual = useWizardStore((s) => s.annualConsumptionKwh);
  const storedMonthly = useWizardStore((s) => s.monthlyConsumptionKwh);
  const setConsumption = useWizardStore((s) => s.setConsumption);
  const storedShape = useWizardStore((s) => s.consumptionShape);
  const storedInputType = useWizardStore((s) => s.consumptionInputType);
  const location = useWizardStore((s) => s.location);
  const market = getMarketConfig(location?.countryCode);

  const monthLabels = i18n.t("months.long", { returnObjects: true }) as string[];
  const shortMonths = i18n.t("months.short", { returnObjects: true }) as string[];

  const [annual, setAnnual] = useState<string>(storedAnnual ? String(storedAnnual) : "");
  const [useMonthly, setUseMonthly] = useState(
    Boolean(storedMonthly) && storedInputType !== "annual-profile" && storedInputType !== "annual-only",
  );
  const [monthlyOpen, setMonthlyOpen] = useState(false);
  const [entryMode, setEntryMode] = useState<"annual" | "monthly">("annual");
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [presetEstimate, setPresetEstimate] = useState(false);
  const [monthly, setMonthly] = useState<string[]>(
    storedMonthly
      ? storedMonthly.map((value) => String(value))
      : Array.from({ length: 12 }, () => ""),
  );

  const [shape, setShape] = useState<ConsumptionShape>(storedShape ?? "default");
  const [origin, setOrigin] = useState<ConsumptionInputType>(storedMonthly ? storedInputType : "monthly-manual");
  const [monthlyEdited, setMonthlyEdited] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseStatus, setParseStatus] = useState<
    "monthly" | "partial" | "annual" | "ambiguous" | "error" | null
  >(null);
  const [fileName, setFileName] = useState<string | null>(null);
  /** Raw imported text, kept so another year can be re-read without a new upload. */
  const [importText, setImportText] = useState<string | null>(null);
  const [importYears, setImportYears] = useState<number[]>([]);
  const [importYear, setImportYear] = useState<number | null>(null);
  /** Annual figure stated in the document, kept apart from the monthly sum. */
  const [statedAnnual, setStatedAnnual] = useState<number | null>(null);
  const [annualConflict, setAnnualConflict] = useState(false);

  /**
   * Opening the native file/camera menu is a native call: if it throws (or the
   * user denied camera access and the web view reports an error), it must never
   * take the app down — show the retry state instead.
   */
  const openFilePicker = () => {
    try {
      fileInputRef.current?.click();
    } catch {
      setParseStatus("error");
    }
  };

  /**
   * Applies a parsed document. Unknown months stay empty instead of becoming
   * a real zero, and the stated annual figure is kept apart from the monthly
   * sum so a disagreement can be shown rather than silently overwritten.
   */
  const applyParsed = (parsed: ParsedConsumption) => {
    setImportYears(parsed.years);
    setImportYear(parsed.year);
    setStatedAnnual(parsed.annual);
    setAnnualConflict(parsed.annualConflict);
    if (parsed.monthly) {
      setMonthly(parsed.monthly.map((value) => (value === null ? "" : String(value))));
      setUseMonthly(true);
      setMonthlyOpen(true);
      setOrigin("imported");
      setMonthlyEdited(false);
      setAnnual(String(parsed.annual ?? Math.round(parsed.monthlySum ?? 0)));
      setParseStatus(parsed.monthsFilled === 12 ? "monthly" : "partial");
      void haptic("medium");
    } else if (parsed.annual) {
      setUseMonthly(false);
      setAnnual(String(Math.round(parsed.annual)));
      setParseStatus("annual");
      void haptic("light");
    } else {
      setParseStatus(parsed.ambiguous ? "ambiguous" : "error");
    }
  };

  const handleFile = async (file: File) => {
    setParsing(true);
    setParseStatus(null);
    setFileName(file.name);
    try {
      const { readConsumptionFile } = await import("@/lib/read-consumption-file");
      const parsed = await readConsumptionFile(file, i18n.language);
      setImportText(parsed.text);
      applyParsed(parsed);
    } catch {
      setParseStatus("error");
    } finally {
      setParsing(false);
    }
  };

  /** Re-reads the already imported document for one specific year only. */
  const selectImportYear = (year: number) => {
    if (!importText) return;
    applyParsed(parseConsumptionText(importText, { year }));
  };

  const previousAnnualRef = useRef("");
  const [shapeOpen, setShapeOpen] = useState(false);
  const annualDisplay = /^\d+$/.test(annual) ? formatNumber(Number(annual), locale) : annual;
  const monthlyFilledCount = monthly.filter((value) => value.trim() !== "").length;
  const monthlyComplete = !useMonthly || monthlyFilledCount === 12;
  const monthlyNumbers = monthly.map((value) => parseLocaleNumber(value, locale) ?? 0);
  const monthlyTotal = sumMonthly(monthlyNumbers);
  const effectiveAnnual = useMonthly ? monthlyTotal : (parseLocaleNumber(annual, locale) ?? 0);
  /**
   * Sanity check on the monthly split, expressed as each month's share of the
   * yearly total instead of an absolute kWh limit — a legitimately
   * high-consumption property is never blocked, only an impossible shape is.
   * Only meaningful once every month is known.
   */
  const maxMonthShare =
    useMonthly && monthlyComplete && monthlyTotal > 0
      ? Math.max(...monthlyNumbers) / monthlyTotal
      : 0;
  const monthShapeImplausible = maxMonthShare > 0.75;
  const monthShapeUneven = !monthShapeImplausible && maxMonthShare > 0.45;
  const valid =
    effectiveAnnual >= MIN_ANNUAL_KWH && effectiveAnnual <= MAX_ANNUAL_KWH && !monthShapeImplausible &&
    (!useMonthly || monthly.every((value) => value.trim() !== "" && parseLocaleNumber(value, locale) !== null));
  const showEstimatedProfile = !useMonthly && valid;
  /**
   * Explain *why* the user cannot continue instead of only disabling the
   * button. Stays hidden until something has actually been entered.
   */
  const touched = useMonthly ? monthly.some((value) => value !== "") : annual !== "";
  const validationKey = !touched
    ? null
    : monthShapeImplausible
      ? "consumption.validation.monthOutOfRange"
      : valid
        ? monthShapeUneven
          ? "consumption.validation.monthUneven"
          : null
        : effectiveAnnual <= 0
          ? "consumption.validation.required"
          : effectiveAnnual < MIN_ANNUAL_KWH
            ? "consumption.validation.tooLow"
            : "consumption.validation.tooHigh";

  const estimatedMonthly = showEstimatedProfile
    ? estimateMonthlyConsumption(
        effectiveAnnual,
        shape,
        market.defaultConsumptionWeights,
        location?.latitude ?? null,
      )
    : null;

  return (
    <StepShell
      step={3}
      totalSteps={totalSteps}
      title={t("consumption.smart.question")}
      subtitle={t("consumption.smart.hint")}
      onBack={onBack}
      footer={
        <Button
className="font-display h-12 w-full rounded-full bg-primary text-[15px] font-bold text-primary-foreground shadow-lg hover:bg-primary/90"
          size="lg"
          disabled={!valid}
          onClick={() => {
            void haptic("medium");
            if (useMonthly) {
              setConsumption(
                !monthlyEdited && storedMonthly && storedAnnual ? storedAnnual : effectiveAnnual,
                monthlyNumbers,
                origin,
                isEstimatedConsumption(origin) ? shape : null,
              );
            } else {
              // Store whole kWh per month — the estimate is a rough split of
              // the annual figure, so keep it integer and avoid decimal noise.
              const roundedEstimated = estimatedMonthly?.map((value) => Math.round(value)) ?? null;
              setConsumption(
                effectiveAnnual,
                roundedEstimated,
                roundedEstimated ? "annual-profile" : "annual-only",
                roundedEstimated ? shape : null,
              );
            }
            onNext();
          }}
        >
          {t("common.next")}
          <ArrowRight className="size-4 text-accent" />
        </Button>
      }
    >
      {entryMode !== "annual" ? (
        <Button variant="ghost" className="h-auto justify-start whitespace-normal text-sm" onClick={() => {
          setEntryMode("annual");
          setMonthlyOpen(false);
          setUseMonthly(false);
        }}>
          {t("consumption.smart.changeMethod")}
        </Button>
      ) : null}
      {/* ── Manual entry card ── */}
      {entryMode === "annual" ? (<>
      <div className="surface-light card-elevated space-y-3 rounded-[28px] px-4 pt-4 pb-3">
        <div className="text-center">
          <p className="text-[11px] font-bold tracking-[0.14em] text-amber-700 uppercase">
            {t("consumption.manual.eyebrow")}
          </p>
          {!useMonthly ? (
            <label className="mt-1 flex items-baseline justify-center gap-1.5">
              <input
                id="annual"
                type="text"
                inputMode="decimal"
                aria-label={t("consumption.annual")}
                value={annualDisplay}
                placeholder="0"
                onFocus={() => {
                  setPresetEstimate(false);
                  previousAnnualRef.current = annual;
                  setAnnual("");
                }}
                onBlur={() => {
                  if (annual === "" && previousAnnualRef.current) setAnnual(previousAnnualRef.current);
                }}
                onChange={(event) =>
                  setAnnual(sanitizeNumericInput(event.target.value).replace(/[\s\u00a0\u202f]/g, ""))
                }
                style={{ width: `${Math.max(1, annualDisplay.length) * 0.82}ch` }}
                className="font-display max-w-[70%] bg-transparent text-center text-[2.75rem] leading-none font-extrabold tracking-tight tabular-nums text-foreground caret-accent outline-hidden placeholder:text-muted-foreground/40"
              />
              <span className="text-sm font-bold text-muted-foreground">{t("units.kwhPerYear")}</span>
            </label>
          ) : (
            <p className="font-display mt-1 text-[2.75rem] leading-none font-extrabold tracking-tight tabular-nums">
              {formatNumber(monthlyTotal, locale)}{" "}
              <span className="font-sans text-sm font-bold text-muted-foreground">{t("units.kwhPerYear")}</span>
            </p>
          )}
          {!useMonthly ? (
            <p className="mt-1.5 flex items-center justify-center gap-1 text-xs text-muted-foreground">
              {valid ? <CheckCircle2 aria-hidden="true" className="size-3.5 text-emerald-600" /> : null}
              {t("consumption.manual.presetsHint")}
            </p>
          ) : null}
        </div>

        {!useMonthly ? (
          <Button variant="ghost" className="h-auto w-full whitespace-normal text-sm" aria-expanded={presetsOpen} onClick={() => setPresetsOpen((open) => !open)}>
            {t("consumption.smart.unsure")}
            <ChevronDown className={`size-4 shrink-0 ${presetsOpen ? "rotate-180" : ""}`} />
          </Button>
        ) : null}
        {presetEstimate ? <p className="text-center text-xs text-muted-foreground">{t("consumption.smart.estimated")}</p> : null}
        {!useMonthly && presetsOpen ? (
          <div className="grid grid-cols-3 gap-1.5">
            {CONSUMPTION_PRESETS.map(({ key, kwh, Icon }) => {
              const on = parseLocaleNumber(annual, locale) === kwh;
              return (
                <Button
                  key={key}
                  type="button"
                  variant={on ? "default" : "secondary"}
                  aria-pressed={on}
                  onClick={() => {
                    void haptic("light");
                    setAnnual(String(kwh));
                    setPresetEstimate(true);
                  }}
                  className="flex h-auto min-h-24 min-w-0 flex-col items-center gap-1 whitespace-normal rounded-2xl px-1 py-2.5 text-center"
                >
                  <Icon className={`size-5 ${on ? "text-accent" : ""}`} />
                  <span className="text-[11.5px] leading-tight font-semibold">{t(`consumption.presets.${key}`)}</span>
                  <span className={`font-display text-[13px] font-extrabold tabular-nums ${on ? "text-accent" : ""}`}>
                    ≈ {formatNumber(kwh, locale)}
                  </span>
                </Button>
              );
            })}
          </div>
        ) : null}

        {validationKey ? (
          <p
            role="alert"
            className={monthShapeUneven ? "text-xs text-foreground" : "text-xs text-destructive"}
          >
            {t(validationKey, { min: MIN_ANNUAL_KWH, max: MAX_ANNUAL_KWH })}
          </p>
        ) : null}


      </div>

      <div className="flex items-center gap-3 px-2" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs font-semibold text-muted-foreground">{t("consumption.or")}</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      </>) : null}
      {/* ── Monthly entry ── */}
      {entryMode === "annual" || monthlyOpen ? (
      <div className="surface-light card-elevated space-y-3 rounded-3xl px-3.5 py-3">
        <Button
          type="button"
          variant="ghost"
          id="monthly-toggle"
          aria-expanded={monthlyOpen}
          onClick={() => {
            void haptic("light");
            if (!monthlyOpen) {
              setEntryMode("monthly");
              setMonthlyOpen(true);
              setUseMonthly(true);
            } else {
              setEntryMode("annual");
              setMonthlyOpen(false);
              if (monthlyFilledCount < 12) setUseMonthly(false);
            }
          }}
          className="flex h-auto w-full items-center gap-3 whitespace-normal p-0 text-left hover:bg-transparent"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
            <BarChart3 className="size-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-foreground">{t("consumption.manual.monthlyRowTitle")}</span>
            <span className="block text-xs leading-snug text-muted-foreground">
              {t("consumption.manual.monthlyRowHint")}
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            {t("consumption.optional")}
          </span>
          <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${monthlyOpen ? "rotate-180" : ""}`} />
        </Button>
        {monthlyOpen ? (<>
      <div className="relative flex flex-col gap-3 border-t border-border pt-3">
        <Button
          type="button"
          variant="ghost"
          onClick={openFilePicker}
          disabled={parsing}
          className="flex h-auto w-full items-center gap-3 whitespace-normal p-0 text-left hover:bg-transparent"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground shadow-sm">
            <FileUp className="size-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-foreground">{t("consumption.upload.rowTitle")}{" "}
              <span className="ml-1 rounded-full bg-accent px-1.5 py-0.5 align-middle text-[10px] font-bold text-accent-foreground">
                {t("consumption.upload.fastest")}
              </span></span>
            <span className="block text-xs leading-snug text-muted-foreground">{t("consumption.upload.rowHint")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Button>

        {parsing ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-border bg-muted p-3">
            <Loader2 className="size-4 shrink-0 animate-spin text-accent" />
            <p className="min-w-0 truncate text-xs font-medium text-foreground">
              {t("consumption.upload.readingFile", { name: fileName ?? "" })}
            </p>
          </div>
        ) : parseStatus === "monthly" || parseStatus === "annual" || parseStatus === "partial" ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-accent/40 bg-muted p-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-accent">
              <CheckCircle2 className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-foreground">{fileName}</p>
              <p className="text-[11px] leading-tight text-muted-foreground">
                {parseStatus === "partial"
                  ? t("consumption.upload.partial", { count: monthlyFilledCount })
                  : t(
                      parseStatus === "monthly"
                        ? "consumption.upload.successMonthly"
                        : "consumption.upload.successAnnual",
                    )}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 shrink-0 px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => {
                setFileName(null);
                setParseStatus(null);
              }}
            >
              <X className="size-3.5" />
              <span className="sr-only">{t("consumption.upload.remove")}</span>
            </Button>
          </div>
        ) : parseStatus === "error" || parseStatus === "ambiguous" ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-3">
            <p className="text-[11px] text-destructive">
              {t(parseStatus === "ambiguous" ? "consumption.upload.ambiguous" : "consumption.upload.error")}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="h-7 shrink-0 border-destructive/40 bg-muted px-2.5 text-xs text-destructive hover:bg-muted hover:text-foreground"
              onClick={openFilePicker}
            >
              {t("consumption.upload.retry")}
            </Button>
          </div>
        ) : null}

        {/* ── Several years in the file: the user picks, we never mix them ── */}
        {importYears.length > 1 ? (
          <div className="space-y-2 rounded-2xl border border-border bg-muted p-3">
            <p className="text-[11px] leading-snug text-muted-foreground">
              {t("consumption.upload.yearQuestion")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {importYears.map((year) => (
                <Button
                  key={year}
                  variant={year === importYear ? "cta" : "outline"}
                  size="sm"
                  className={
                    year === importYear
                      ? "h-7 rounded-full px-3 text-xs"
                      : "h-7 rounded-full border-border bg-muted px-3 text-xs text-foreground hover:bg-muted hover:text-foreground"
                  }
                  onClick={() => {
                    void haptic("light");
                    selectImportYear(year);
                  }}
                >
                  {year}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        {/* ── Stated annual figure disagrees with the monthly sum ── */}
        {annualConflict && statedAnnual !== null ? (
          <div className="space-y-2 rounded-2xl border border-amber-300/50 bg-amber-400/15 p-3">
            <p className="text-[11px] leading-snug text-foreground">
              {t("consumption.upload.conflict", {
                annual: formatNumber(statedAnnual, locale),
                sum: formatNumber(monthlyTotal, locale),
              })}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-7 rounded-full border-border bg-muted px-3 text-xs text-foreground hover:bg-muted hover:text-foreground"
                onClick={() => {
                  setUseMonthly(false);
                  setAnnual(String(Math.round(statedAnnual)));
                  setAnnualConflict(false);
                }}
              >
                {t("consumption.upload.useAnnual")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 rounded-full border-border bg-muted px-3 text-xs text-foreground hover:bg-muted hover:text-foreground"
                onClick={() => {
                  setAnnual(String(Math.round(monthlyTotal)));
                  setMonthlyEdited(true);
                  setAnnualConflict(false);
                }}
              >
                {t("consumption.upload.useMonthlySum")}
              </Button>
            </div>
          </div>
        ) : null}


        {/*
          Not `hidden`: on iPad WKWebView anchors the native "Take Photo /
          Photo Library" popover to the input's own rect, and a display:none
          input has no rect. The input stays invisible but keeps a real
          on-screen position inside the upload card.
        */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.xlsx,.xls,.csv,.txt,application/pdf,image/*,.png,.jpg,.jpeg,.webp,.heic"
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-4 left-1/2 size-px -translate-x-1/2 opacity-0"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void handleFile(file);
          }}
        />
      </div>

          {useMonthly ? (<div className="space-y-2.5 border-t border-border pt-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs font-medium text-foreground">{t("consumption.monthlyTitle")}</p>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {shortMonths[0]}–{shortMonths[11]}
              </span>
            </div>
            <p className="text-[11px] leading-snug text-muted-foreground">{t("consumption.monthlyHint")}</p>
            {isEstimatedConsumption(origin) ? (
              <p className="rounded-xl bg-surface-cream/90 px-2.5 py-1.5 text-[11px] leading-snug text-brand-black">
                {t("result.monthlyOriginEstimatedNote")}
              </p>
            ) : null}
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {monthly.map((value, index) => (
                <div key={monthLabels[index]}>
                  <Label className="text-[10px] text-muted-foreground">
                    {monthLabels[index]}
                  </Label>
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={value}
                    onChange={(event) => {
                      const next = [...monthly];
                      next[index] = sanitizeNumericInput(event.target.value);
                      setMonthly(next);
                      setMonthlyEdited(true);
                      setOrigin(editedConsumptionOrigin(origin));
                    }}
                    className="mt-0.5 h-8 rounded-lg border-border bg-muted px-1.5 text-[13px] text-foreground placeholder:text-muted-foreground"
                  />
                </div>
              ))}
            </div>
            <div className="flex items-baseline justify-between rounded-xl bg-muted px-3 py-2">
              <p className="text-xs text-muted-foreground">
                {monthlyComplete
                  ? t("consumption.total")
                  : t("consumption.upload.partialSum", { count: monthlyFilledCount })}
              </p>
              <p className="text-base font-bold text-foreground">
                {formatNumber(monthlyTotal, locale)}{" "}
                <span className="text-[11px] font-normal text-muted-foreground">{t("units.kwhPerYear")}</span>
              </p>
            </div>
          </div>) : (<p className="rounded-xl bg-muted px-3 py-2 text-sm font-semibold">{formatNumber(effectiveAnnual, locale)} {t("units.kwhPerYear")}</p>)}
          </>) : null}

      </div>

      ) : null}
      {entryMode === "annual" && showEstimatedProfile && estimatedMonthly ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-3 px-2">
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
            <span className="text-xs font-semibold text-muted-foreground">{t("consumption.optional")}</span>
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
          </div>
          <Button
            type="button"
            variant="ghost"
            aria-expanded={shapeOpen}
            onClick={() => setShapeOpen((open) => !open)}
            className="card-elevated flex h-auto w-full items-center gap-3 whitespace-normal rounded-3xl bg-card px-3.5 py-3 text-left hover:bg-muted"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
              <CalendarRange className="size-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-foreground">{t("consumption.shape.optionalTitle")}</span>
              <span className="block text-xs leading-snug text-muted-foreground">
                {t(`consumption.shape.${shape}.title`)}
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              {t("consumption.optional")}
            </span>
            <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${shapeOpen ? "rotate-180" : ""}`} />
          </Button>
          {shapeOpen ? (<>
          <div>
            <p className="text-xs text-muted-foreground">{t("consumption.shape.help")}</p>
          </div>

          <ConsumptionShapePicker
            value={shape}
            onChange={(next) => {
              void haptic("light");
              setShape(next);
            }}
            marketDefaultWeights={market.defaultConsumptionWeights}
            latitude={location?.latitude ?? null}
          />

          </>) : null}
        </div>
      ) : null}
    </StepShell>
  );
}