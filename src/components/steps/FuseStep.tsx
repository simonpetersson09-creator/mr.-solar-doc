import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, Check, CheckCircle2, ChevronDown, Info, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StepShell } from "@/components/StepShell";
import { useAppLocale } from "@/hooks/use-app-locale";
import { formatDecimal, parseLocaleNumber } from "@/lib/format";
import { sanitizeNumericInput } from "@/lib/numeric-input";
import {
  defaultGridProfileFor,
  getConnectionConfig,
  type ConnectionOption,
} from "@/config/connections";
import {
  CAPACITY_BOUNDS,
  connectionCapacityAmount,
  connectionCapacityToMaxAcPowerKw,
  connectionCapacityUnit,
  isValidConnectionCapacity,
  FALLBACK_INPUT_TYPES,
  type ConnectionCapacity,
  type ConnectionCapacityInputType,
} from "@/config/connection-capacity";
import { connectionOptionLabel } from "@/lib/connection-display";
import {
  GRID_FREQUENCY_OPTIONS,
  SERVICE_TYPE_OPTIONS,
  isPresetVoltage,
  isValidCustomVoltage,
  splitPhaseLineToNeutral,
  voltageForPhaseChoice,
  voltageForServiceSwitch,
  voltageOptionsForService,
  type ServiceType,
} from "@/config/grid";
import { useWizardStore } from "@/state/wizard-store";
import { haptic } from "@/services/native-service";
import { PanelDetailsCard } from "@/components/steps/PanelDetailsCard";
import { getPvConnectionRules } from "@/config/pv-connection-rules";

/** Phase models offered by the explicit phase choice (ampere markets). */
const PHASE_CHOICE_OPTIONS: readonly ServiceType[] = ["single-phase", "three-phase"];

interface FuseStepProps {
  totalSteps: number;
  onBack: () => void;
  onSubmit: () => void;
}

export function FuseStep({ totalSteps, onBack, onSubmit }: FuseStepProps) {
  const { t } = useTranslation();
  const previousRef = useRef<{ custom: boolean; selectedId: string | null; customValue: string } | null>(null);
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [editGrid, setEditGrid] = useState(false);
  const { locale } = useAppLocale();
  const location = useWizardStore((s) => s.location);
  const storedCapacity = useWizardStore((s) => s.connectionCapacity);
  const setConnectionCapacity = useWizardStore((s) => s.setConnectionCapacity);
  const selectConnectionOption = useWizardStore((s) => s.selectConnectionOption);
  const gridConfirmed = useWizardStore((s) => s.gridConfirmed);
  const setGridConfirmed = useWizardStore((s) => s.setGridConfirmed);
  const serviceType = useWizardStore((s) => s.gridServiceType);
  const voltageV = useWizardStore((s) => s.gridVoltageV);
  const lineToNeutralVoltageV = useWizardStore((s) => s.gridLineToNeutralVoltageV);
  const frequencyHz = useWizardStore((s) => s.gridFrequencyHz);
  const setGridProfile = useWizardStore((s) => s.setGridProfile);
  const setGridDefaults = useWizardStore((s) => s.setGridDefaults);

  const connection = getConnectionConfig(location?.countryCode);
  const storedCapacityType = storedCapacity?.type ?? null;
  const countryCode = location?.countryCode?.toUpperCase();
  const countryFlagUrl = countryCode
    ? `https://flagcdn.com/w40/${countryCode.toLowerCase()}.png`
    : null;
  const countryName = (() => {
    if (!countryCode) return "";
    try {
      return (
        new Intl.DisplayNames([locale], { type: "region" }).of(countryCode) ?? countryCode
      );
    } catch {
      return countryCode;
    }
  })();


  // The country decides the initial grid profile; a manual override wins.
  useEffect(() => {
    setGridDefaults(defaultGridProfileFor(connection));
  }, [connection.countryCode, setGridDefaults]); // eslint-disable-line react-hooks/exhaustive-deps
  // The generic fallback lets the user state the connection in the unit they
  // actually have on their contract: A, kW or kVA. Verified profiles keep the
  // country's own unit — this selector never applies to them.
  const [fallbackInputType, setFallbackInputType] = useState<ConnectionCapacityInputType>(
    () =>
      connection.status !== "verified" && storedCapacityType
        ? storedCapacityType
        : connection.capacityInputType,
  );
  const inputType =
    connection.status === "verified" ? connection.capacityInputType : fallbackInputType;
  const unit = connectionCapacityUnit(inputType);
  const bounds = CAPACITY_BOUNDS[inputType];

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (!storedCapacity) return connection.defaultConnection;
    const match = connection.connectionOptions.find(
      (option) =>
        option.capacity.type === storedCapacity.type &&
        connectionCapacityAmount(option.capacity) ===
          connectionCapacityAmount(storedCapacity) &&
        // Voltage identifies an ampere option (BE 3x230 vs 3N400). Contracted
        // kVA/kW options are grid-independent totals, so voltage is ignored —
        // otherwise a persisted value from an older build would look "custom".
        (option.capacity.type !== "amperage" ||
          (option.capacity.voltageV ?? null) === (storedCapacity.voltageV ?? null)),
    );

    return match?.id ?? null;
  });
  const [custom, setCustom] = useState(
    connection.connectionOptions.length === 0 || (storedCapacity !== null && selectedId === null),
  );
  const [customValue, setCustomValue] = useState(
    custom && storedCapacity ? String(connectionCapacityAmount(storedCapacity)) : "",
  );

  // Custom voltage: an extra option after the presets, using the same
  // voltage value in the existing power formula.
  const [customVoltage, setCustomVoltage] = useState(!isPresetVoltage(voltageV, serviceType));
  const [customVoltageValue, setCustomVoltageValue] = useState(
    isPresetVoltage(voltageV, serviceType) ? "" : String(voltageV),
  );
  const parsedCustomVoltage = parseLocaleNumber(customVoltageValue, locale);
  const customVoltageValid = isValidCustomVoltage(parsedCustomVoltage);
  const voltageValid = !customVoltage || customVoltageValid;

  /**
   * Builds the capacity for a given amount in the country's own unit.
   * A country option always carries its OWN grid profile — that is what makes
   * "3 x 25 A" mean the same thing as the country defines it. Manual amounts
   * use whatever profile is currently set in the advanced settings.
   */
  const capacityFor = (amount: number, option?: ConnectionOption): ConnectionCapacity => {
    const profile = option
      ? {
          serviceType: option.capacity.serviceType ?? serviceType,
          voltageV: option.capacity.voltageV ?? voltageV,
          lineToNeutralVoltageV: option.capacity.lineToNeutralVoltageV ?? null,
          frequencyHz: option.capacity.frequencyHz ?? frequencyHz,
        }
      : { serviceType, voltageV, lineToNeutralVoltageV, frequencyHz };
    if (inputType === "contracted-kva") return { type: "contracted-kva", kva: amount, ...profile };
    if (inputType === "contracted-kw") return { type: "contracted-kw", kw: amount, ...profile };
    return { type: "amperage", amperageA: amount, ...profile };
  };


  const selectedOption = connection.connectionOptions.find((o) => o.id === selectedId) ?? null;
  const customAmount = parseLocaleNumber(customValue, locale) ?? 0;
  const capacity: ConnectionCapacity | null = custom
    ? capacityFor(customAmount)
    : selectedOption
      ? capacityFor(connectionCapacityAmount(selectedOption.capacity), selectedOption)
      : storedCapacity;

  // A generic/unsupported country profile is not a local standard. The user
  // must confirm the grid data before the calculation may use it.
  const isVerified = connection.status === "verified";
  const capacityValid =
    isValidConnectionCapacity(capacity) && voltageValid && (isVerified || gridConfirmed);
  const maxAc = capacity
    ? connectionCapacityToMaxAcPowerKw(capacity, {
        ...(connection.contractedKvaPowerFactor === undefined
          ? {}
          : { contractedKvaPowerFactor: connection.contractedKvaPowerFactor }),
      })
    : 0;

  // A per-phase prefix ("3 x ") is only meaningful for amperes. Contracted
  // kVA/kW are totals and must never be rendered as a per-phase product.
  const optionLabel = (option: ConnectionOption) =>
    connectionOptionLabel(option, (amount, decimals) =>
      formatDecimal(amount, locale, decimals),
    );


  const serviceLabel = (type: ServiceType) =>
    t(
      type === "single-phase"
        ? "fuse.grid.phase1"
        : type === "two-phase"
          ? "fuse.grid.twoPhase"
          : type === "three-phase"
            ? "fuse.grid.phase3"
            : "fuse.grid.splitPhase",
    );
  /** Split-phase is displayed as "120/240 V" — the 240 V drives the power. */
  const voltageLabel = (value: number) =>
    serviceType === "split-phase"
      ? `${splitPhaseLineToNeutral(value)}/${value} V`
      : `${value} V`;

  // Ampere markets where both 1- and 3-phase are normal ask for the phase
  // model explicitly: an ampere figure alone has no correct AC meaning.
  const showPhaseChoice = inputType === "amperage" && (connection.phaseChoice ?? false);

  /** The premise the calculation actually uses, e.g. "3-phase · 400 V · 35 A". */
  const resolvedConnectionLabel = !capacity
    ? null
    : capacity.type === "amperage"
      ? `${serviceLabel(serviceType)} · ${voltageLabel(voltageV)} · ${formatDecimal(
          connectionCapacityAmount(capacity),
          locale,
          0,
        )} A`
      : `${formatDecimal(connectionCapacityAmount(capacity), locale, 2)} ${connectionCapacityUnit(
          capacity.type,
        )}${
          capacity.type === "contracted-kva"
            ? ` · PF ${formatDecimal(connection.contractedKvaPowerFactor ?? 1, locale, 2)}`
            : ""
        }`;

  const chipClass = (active: boolean) =>
    active
      ? "min-h-11 rounded-2xl px-2 py-2 text-sm font-bold shadow-lg transition-all active:scale-[0.97]"
      : "min-h-11 rounded-2xl bg-muted px-2 py-2 text-sm font-semibold text-foreground transition-all active:scale-[0.97]";
  const chipStyle = (active: boolean) =>
    active ? { background: "var(--brand-black)", color: "#fff" } : undefined;

  const bigValue = custom
    ? customValue
    : selectedOption
      ? formatDecimal(connectionCapacityAmount(selectedOption.capacity), locale, inputType === "amperage" ? 0 : 2)
      : "";
  const capacityLabel =
    connection.localTerm && isVerified && locale.toLowerCase().startsWith("sv")
      ? connection.localTerm
      : t(`fuse.capacity.${inputType}.label`);

  return (
    <StepShell
      step={4}
      totalSteps={totalSteps}
      title={isVerified ? t(connection.questionKey) : t("fuse.genericTitle")}
      subtitle={t(connection.helpTextKey)}
      onBack={onBack}
      footer={
        <Button
          className="font-display h-12 w-full rounded-full bg-primary text-[15px] font-bold text-primary-foreground shadow-lg hover:bg-primary/90"
          size="lg"
          disabled={!capacityValid}
          onClick={() => {
            void haptic("success");
            if (!custom && selectedOption) {
              selectConnectionOption(
                selectedOption.id,
                capacity!,
                selectedOption.impliedServiceType,
              );
            } else {
              setConnectionCapacity(capacity);
            }
            onSubmit();
          }}
        >
          {t("common.next")}
          <ArrowRight className="size-4 text-accent" />
        </Button>
      }
    >
      {/* ── Capacity card ── */}
      <div className="surface-light card-elevated space-y-3 rounded-[28px] px-4 pt-4 pb-3">
        <div className="text-center">
          <p className="text-[11px] font-bold tracking-[0.14em] text-amber-700 uppercase">
            {capacityLabel}
          </p>
          <label className="mt-1 flex items-baseline justify-center gap-1.5">
            <input
              id="custom-capacity"
              type="text"
              inputMode="decimal"
              aria-label={capacityLabel}
              value={bigValue}
              placeholder="0"
              onFocus={() => {
                // Tapping the number starts a fresh own value; blur restores.
                previousRef.current = { custom, selectedId, customValue };
                setSelectedId(null);
                setCustomValue("");
                setCustom(true);
              }}
              onBlur={() => {
                const prev = previousRef.current;
                if (customValue === "" && prev) {
                  setCustom(prev.custom);
                  setSelectedId(prev.selectedId);
                  setCustomValue(prev.customValue);
                }
              }}
              onChange={(event) => {
                const raw = sanitizeNumericInput(event.target.value);
                setCustomValue(raw);
                const parsed = parseLocaleNumber(raw, locale);
                const next = parsed === null ? null : capacityFor(parsed);
                setConnectionCapacity(isValidConnectionCapacity(next) ? next : null);
              }}
              style={{ width: `${Math.max(1, bigValue.length) * 0.9}ch` }}
              className="font-display max-w-[60%] bg-transparent text-center text-[2.75rem] leading-none font-extrabold tracking-tight tabular-nums text-foreground caret-accent outline-hidden placeholder:text-muted-foreground/40"
            />
            <span className="text-lg font-bold text-muted-foreground">{unit}</span>
          </label>
          <p className="mt-1.5 flex items-center justify-center gap-1 text-xs text-muted-foreground">
            {capacityValid ? <CheckCircle2 aria-hidden="true" className="size-3.5 text-emerald-600" /> : null}
            {t("fuse.tapToType")}
          </p>
        </div>

        {showPhaseChoice ? (
          <div className="grid grid-cols-2 gap-1.5">
            {PHASE_CHOICE_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={serviceType === option}
                onClick={() => {
                  void haptic("light");
                  setCustomVoltage(false);
                  // An explicit phase choice always snaps the voltage to that
                  // service's nominal value: 230 V LN / 400 V LL.
                  setGridProfile({
                    serviceType: option,
                    voltageV: voltageForPhaseChoice(option),
                  });
                }}
                className={chipClass(serviceType === option)}
                style={chipStyle(serviceType === option)}
              >
                {serviceLabel(option)}
              </button>
            ))}
          </div>
        ) : null}

        {!isVerified ? (
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{t("fuse.capacity.inputUnit")}</Label>
            <div className="grid grid-cols-3 gap-1.5">
              {FALLBACK_INPUT_TYPES.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={inputType === option}
                  onClick={() => {
                    void haptic("light");
                    if (option === inputType) return;
                    // A new unit is a new statement: clear the amount and the
                    // earlier confirmation.
                    setFallbackInputType(option);
                    setSelectedId(null);
                    setCustomValue("");
                    setCustom(true);
                    setConnectionCapacity(null);
                    setGridConfirmed(false);
                  }}
                  className={chipClass(inputType === option)}
                  style={chipStyle(inputType === option)}
                >
                  {connectionCapacityUnit(option)}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {connection.connectionOptions.length > 0 ? (
          <div className="grid grid-cols-3 gap-1.5">
            {connection.connectionOptions.map((option) => {
              const on = !custom && selectedId === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    void haptic("light");
                    setCustom(false);
                    setSelectedId(option.id);
                    selectConnectionOption(
                      option.id,
                      capacityFor(connectionCapacityAmount(option.capacity), option),
                      option.impliedServiceType,
                    );
                  }}
                  className={chipClass(on)}
                  style={chipStyle(on)}
                >
                  {optionLabel(option)}
                </button>
              );
            })}
          </div>
        ) : null}

        {custom && customValue !== "" && !capacityValid && (isVerified || gridConfirmed) ? (
          <p role="alert" className="text-xs text-red-600">
            {t("fuse.capacity.invalid", { min: bounds.min, max: bounds.max, unit })}
          </p>
        ) : null}

        {!isVerified ? (
          <div className="space-y-2 rounded-2xl bg-amber-50 px-3 py-2.5">
            <p className="text-[11px] leading-relaxed text-amber-900">
              {t("fuse.unverifiedCountryNotice")}
            </p>
            <button
              type="button"
              aria-pressed={gridConfirmed}
              onClick={() => {
                void haptic("light");
                setGridConfirmed(!gridConfirmed);
              }}
              className={`${chipClass(gridConfirmed)} w-full`}
              style={chipStyle(gridConfirmed)}
            >
              {gridConfirmed ? (
                <span className="flex items-center justify-center gap-1.5">
                  <Check className="size-3.5" strokeWidth={3} />
                  {t("fuse.confirmedGrid")}
                </span>
              ) : (
                t("fuse.confirmGrid")
              )}
            </button>
          </div>
        ) : null}

        {capacityValid ? (
          <div className="flex items-center justify-between gap-3 border-t border-border pt-2.5">
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <Zap className="size-3.5 shrink-0 text-amber-600" />
              <span className="truncate">{t("fuse.maxAc")}</span>
            </span>
            <span className="shrink-0 text-sm font-bold text-foreground">
              {formatDecimal(maxAc, locale, 2)}{" "}
              <span className="text-[11px] font-normal text-muted-foreground">kW</span>
            </span>
          </div>
        ) : null}
      </div>

      {/* ── Grid settings: collapsed, optional ── */}
      <div className="surface-light card-elevated rounded-3xl px-3.5 py-3">
        <button
          type="button"
          aria-expanded={editGrid}
          onClick={() => {
            void haptic("light");
            setEditGrid((open) => !open);
          }}
          className="flex w-full items-center gap-3 text-left"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/25 text-amber-700">
            <Zap className="size-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-foreground">
              {t("fuse.grid.section")}
              <span className="ml-1.5 rounded-full bg-accent/30 px-1.5 py-0.5 align-middle text-[10px] font-bold text-amber-800">
                {t("consumption.optional")}
              </span>
            </span>
            <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              {countryFlagUrl ? (
                <img
                  src={countryFlagUrl}
                  alt=""
                  aria-hidden="true"
                  className="h-3 w-[18px] shrink-0 rounded-[2px] object-cover"
                  loading="lazy"
                />
              ) : null}
              <span className="truncate">
                {[countryName, serviceLabel(serviceType), voltageLabel(voltageV), `${frequencyHz} Hz`]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </span>
          <ChevronDown
            className={`size-4 shrink-0 text-muted-foreground transition-transform ${editGrid ? "rotate-180" : ""}`}
          />
        </button>

        {editGrid ? (
          <div className="mt-3 space-y-3 border-t border-border pt-3">
            {/* Phase is chosen in the capacity card for ampere markets with
                phaseChoice — offering it here too would duplicate it. */}
            {showPhaseChoice ? null : (
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">{t("fuse.grid.serviceType")}</Label>
                <div className="grid grid-cols-2 gap-1.5">
                  {SERVICE_TYPE_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        setCustomVoltage(false);
                        setGridProfile({
                          serviceType: option,
                          voltageV: voltageForServiceSwitch(option, voltageV),
                        });
                      }}
                      className={chipClass(serviceType === option)}
                      style={chipStyle(serviceType === option)}
                    >
                      {serviceLabel(option)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-[11px] text-muted-foreground">{t("fuse.grid.voltage")}</Label>
              <div className="grid grid-cols-3 gap-1.5">
                {voltageOptionsForService(serviceType).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setCustomVoltage(false);
                      setGridProfile({ voltageV: option });
                    }}
                    className={chipClass(!customVoltage && voltageV === option)}
                    style={chipStyle(!customVoltage && voltageV === option)}
                  >
                    {voltageLabel(option)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setCustomVoltage(true);
                    if (customVoltageValid) setGridProfile({ voltageV: parsedCustomVoltage! });
                  }}
                  className={chipClass(customVoltage)}
                  style={chipStyle(customVoltage)}
                >
                  {t("fuse.grid.voltageOther")}
                </button>
              </div>

              {customVoltage ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="custom-voltage" className="text-[11px] text-muted-foreground">
                      {t("fuse.grid.voltageOtherLabel")}
                    </Label>
                    <Input
                      id="custom-voltage"
                      type="text"
                      inputMode="decimal"
                      value={customVoltageValue}
                      onChange={(event) => {
                        const raw = sanitizeNumericInput(event.target.value);
                        setCustomVoltageValue(raw);
                        const parsed = parseLocaleNumber(raw, locale);
                        if (isValidCustomVoltage(parsed)) setGridProfile({ voltageV: parsed! });
                      }}
                      className="h-8 w-20 rounded-full text-xs"
                    />
                    <span className="text-xs text-muted-foreground">V</span>
                  </div>
                  {!customVoltageValid ? (
                    <p className="text-[11px] text-red-600">{t("fuse.grid.voltageInvalid")}</p>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] text-muted-foreground">{t("fuse.grid.frequency")}</Label>
              <div className="grid grid-cols-2 gap-1.5">
                {GRID_FREQUENCY_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setGridProfile({ frequencyHz: option })}
                    className={chipClass(frequencyHz === option)}
                    style={chipStyle(frequencyHz === option)}
                  >
                    {option} Hz
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {`${t("fuse.gridAssumptionDynamic", {
                service: serviceLabel(serviceType),
                voltage: voltageLabel(voltageV),
              })} ${isVerified ? t("fuse.grid.hint") : t("fuse.grid.unverifiedHint")}`}
            </p>
          </div>
        ) : null}
      </div>

      {/* Elcentral (US/CA busbar rule) — optional advanced details */}
      {getPvConnectionRules(countryCode).busbarBackfeedRule ? <PanelDetailsCard /> : null}

      {/* ── Important to know: collapsed row ── */}
      <div className="surface-light card-elevated rounded-3xl px-3.5 py-3">
        <button
          type="button"
          aria-expanded={showDisclaimer}
          onClick={() => setShowDisclaimer((open) => !open)}
          className="flex w-full items-center gap-3 text-left"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/25 text-amber-700">
            <Info className="size-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-foreground">{t("fuse.disclaimerTitle")}</span>
            <span className="block text-xs text-muted-foreground">{t("fuse.disclaimerHint")}</span>
          </span>
          <ChevronDown
            className={`size-4 shrink-0 text-muted-foreground transition-transform ${showDisclaimer ? "rotate-180" : ""}`}
          />
        </button>
        {showDisclaimer ? (
          <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
            {t("fuse.disclaimer")}
          </p>
        ) : null}
      </div>
    </StepShell>
  );
}
