import { buildSensitivityAnalysis, type LifetimeProjectionParams } from "./sensitivity";
import {
  ABSOLUTE_MAX_DC_AC_RATIO,
  CALCULATION_VERSION,
  EU_GRID_PHASES,
  EU_GRID_VOLTAGE_V,
  MAX_PAYBACK_YEARS,
  MIN_PAYBACK_YEARS,

  MAX_RECOMMENDED_KWP,
  MIN_PLAUSIBLE_ANNUAL_CONSUMPTION_KWH,
  MIN_RECOMMENDED_KWP,
  MINIMUM_SIZE_NOTE_FACTOR,
  PANEL_WATTAGE_KWP,
  SOLAR_SEASON_MONTH_INDEXES,
} from "@/config/constants";
import { analyzeConsumptionProfile, determineTargetDcAcRange } from "./consumption-profile";
import { isEstimatedConsumption } from "@/lib/consumption-provenance";
import { selectRecommendedSystem } from "./candidate-selection";
import { buildPresentationValues } from "./presentation";
import { calculateEconomicValue, nonNegative } from "./electricity-price";
import { buildPaybackScenarios, calculateMaxInvestment } from "./payback";
import { calculateProductionCost } from "./production-cost";
import { buildLifetimeProjection } from "./degradation";
import { dcAcRatio, oversizingPercent } from "./inverter-sizing";
import { applyClippingLoss, clippingModelMatchesRatio, type ClippingLossModel } from "./clipping";
import { evaluateSystemCandidate } from "./candidate-selection";
import { selectLossBasedSystem, selectRatioBasedSystem } from "./loss-based-inverter";
import {
  DEFAULT_GRID_FREQUENCY_HZ,
  SERVICE_TYPE_FOR_PHASE_COUNT,
  kwPerAmpForService,
  maxAcPowerKwFor,
  type PhaseCount,
} from "@/config/grid";
import { recommendArraySize } from "./solar-sizing";
import type { PvLimitBinding } from "@/config/pv-connection-rules";
import { buildInverterOptions, inverterCatalogFor } from "@/config/inverter-catalog";
import {
  clampShare,
  monthlyOverlapCapKwh,
  resolveSelfConsumptionShare,
  type LoadProfileClass,
  splitProduction,
  summariseSelfConsumption,
} from "./self-consumption";
import {
  CalculationValidationError,
  validateCalculationInput,
  validateCalculationResult,
} from "./validation";
import type {
  ClippingOutcome,
  CalculationOutcome,
  EconomicsAvailability,
  CalculationInput,
  CalculationResult,
  RecommendationReason,
  SizingBasis,
} from "./types";

/**
 * The grid connection cannot carry even the smallest supported inverter.
 * A real-world situation, not a broken calculation: it is surfaced as its own
 * outcome so the UI can explain it instead of showing a technical error.
 */
export class GridTooSmallError extends Error {
  readonly maxAcPowerKw: number;
  readonly minimumSupportedInverterKw: number;
  constructor(maxAcPowerKw: number, minimumSupportedInverterKw: number) {
    super(
      `Grid connection ${maxAcPowerKw} kW is below the smallest supported inverter ${minimumSupportedInverterKw} kW`,
    );
    this.name = "GridTooSmallError";
    this.maxAcPowerKw = maxAcPowerKw;
    this.minimumSupportedInverterKw = minimumSupportedInverterKw;
  }
}

/**
 * Pure calculation entry point.
 * Calculation Engine -> Calculation Result -> UI / Report Service
 */
export function calculateSolarSystem(input: CalculationInput): CalculationResult {
  // Mandatory gate 1: nothing is computed from invalid or impossible input.
  const inputIssues = validateCalculationInput(input);
  if (inputIssues.length > 0) throw new CalculationValidationError(inputIssues, "input");

  const notes: string[] = [];

  // The engine consumes ONE normalised ceiling. Whether the user answered in
  // amperes, kVA or kW was resolved by the connection-capacity layer before
  // this point; nothing country- or unit-specific lives in here.
  const gridVoltageV = input.electrical.gridVoltageV ?? EU_GRID_VOLTAGE_V;
  const gridPhases = input.electrical.gridPhases ?? EU_GRID_PHASES;
  const serviceType =
    input.electrical.serviceType ??
    SERVICE_TYPE_FOR_PHASE_COUNT[(gridPhases as PhaseCount) ?? EU_GRID_PHASES];
  const mainFuseAmp = input.electrical.mainFuseAmp ?? null;
  const useLegacyFactor =
    input.electrical.gridVoltageV === undefined &&
    input.electrical.kwPerAmp !== undefined &&
    mainFuseAmp !== null;
  const kwPerAmp = useLegacyFactor
    ? input.electrical.kwPerAmp!
    : kwPerAmpForService(serviceType, gridVoltageV);
  const maxAcPowerKw =
    input.electrical.maxAcPowerKw ??
    (useLegacyFactor
      ? mainFuseAmp! * kwPerAmp
      : maxAcPowerKwFor({
          mainFuseAmp: mainFuseAmp ?? 0,
          voltageV: gridVoltageV,
          serviceType,
        }));


  // Two independent ceilings: what the connection can carry, and what the
  // country permits to connect. Sizing must respect the lower one, and the
  // binding rule is carried through so the reason shown is the real one.
  const pvRuleLimitKw = input.electrical.pvPowerLimitKw ?? null;
  const pvLimitBinding: PvLimitBinding =
    input.electrical.pvLimitBinding ??
    (pvRuleLimitKw != null && pvRuleLimitKw < maxAcPowerKw - 1e-9
      ? "pv-rule"
      : "connection-capacity");
  const acCeilingKw =
    pvRuleLimitKw != null ? Math.min(maxAcPowerKw, pvRuleLimitKw) : maxAcPowerKw;
  if (pvLimitBinding !== "connection-capacity") notes.push(`pv-limit-${pvLimitBinding}`);

  // Which inverter products actually exist for THIS service. A scalar kW
  // ceiling cannot tell a 1-phase 230 V supply from a 3-phase 400 V one, so
  // without the catalogue the engine would offer three-phase-only products on
  // a single-phase house.
  const inverterCatalog = inverterCatalogFor({
    serviceType,
    countryCode: input.location.countryCode,
  });
  const inverterOptions =
    input.inverterSizesKw && input.inverterSizesKw.length > 0
      ? input.inverterSizesKw
          .filter((kw) => kw > 0)
          .map((kw) => ({ unitKw: kw, unitCount: 1, totalAcKw: kw }))
      : buildInverterOptions(inverterCatalog, acCeilingKw);
  if (inverterCatalog.serviceType !== "three-phase") {
    notes.push(`inverter-catalog-${inverterCatalog.id}`);
  }

  const sizing = recommendArraySize({
    desiredAnnualKwh: input.consumption.annualKwh,
    annualKwhPerKwp: input.resource.annualKwhPerKwp,
    maxAcPowerKw: acCeilingKw,
  });
  // Only say "limited by the main fuse" when the connection capacity really is
  // the binding ceiling. When a national PV rule or the busbar rule binds, the
  // consumer must be told THAT instead — changing the fuse would not help.
  if (sizing.limitedByGrid) {
    notes.push(
      pvLimitBinding === "connection-capacity" ? "limited-by-main-fuse" : "limited-by-pv-rule",
    );
  }

  // Consumption + PVGIS -> profile analysis -> dynamic DC/AC target window.
  const consumptionProfile = analyzeConsumptionProfile({
    monthlyConsumptionKwh: input.consumption.monthlyKwh,
    annualConsumptionKwh: input.consumption.annualKwh,
    monthlyKwhPerKwp: input.resource.monthlyKwhPerKwp,
  });
  const targetDcAcRange = determineTargetDcAcRange(consumptionProfile.category);

  const monthlyYieldTotal = input.resource.monthlyKwhPerKwp.reduce((a, b) => a + b, 0);
  const solarSeasonProductionShare =
    monthlyYieldTotal > 0
      ? SOLAR_SEASON_MONTH_INDEXES.reduce(
          (sum, i) => sum + (input.resource.monthlyKwhPerKwp[i] ?? 0),
          0,
        ) / monthlyYieldTotal
      : 0;

  // Candidate systems -> technical constraints -> recommended system.
  // Every candidate is a whole number of panels on a real inverter, so the
  // winner is a physically buildable system.
  const panelPowerKwp = input.panelPowerKwp ?? PANEL_WATTAGE_KWP;
  const selection = selectRecommendedSystem({
    targetKwp: sizing.recommendedKwp,
    referenceKwp: sizing.referenceKwp,
    maxAcPowerKw: acCeilingKw,
    inverterOptions,
    panelPowerKwp,
    targetRange: targetDcAcRange,
    monthlyKwhPerKwp: input.resource.monthlyKwhPerKwp,
    annualConsumptionKwh: input.consumption.annualKwh,
    monthlyConsumptionKwh: input.consumption.monthlyKwh,
    solarSeasonProductionShare,
  });
  if (selection.status === "grid-too-small") {
    // The options above are already cut at the AC ceiling, so when none fit
    // the selector only sees an empty list and reports 0 kW. The smallest
    // product the user would need is the catalogue's smallest unit.
    const catalogueMinKw = Math.min(
      ...inverterCatalog.unitSizesKw.filter((kw) => kw > 0),
    );
    const minimumKw =
      selection.minimumSupportedInverterKw > 0
        ? selection.minimumSupportedInverterKw
        : Number.isFinite(catalogueMinKw)
          ? catalogueMinKw
          : 0;
    throw new GridTooSmallError(selection.maxAcPowerKw, minimumKw);
  }
  // With real hourly data the inverter follows the loss rule (smallest single
  // configuration with <= 35 % DC/AC and <= 1 % modelled clipping); the array
  // keeps the motivated size unless the connection forces fewer panels.
  let best = selection.best;
  let lossClipping: ClippingLossModel | null = null;
  let inverterChoice: CalculationResult["inverterChoice"] = { rule: "profile", smallerAlternative: null };
  const minCount = Math.max(1, Math.ceil((MIN_RECOMMENDED_KWP - 1e-9) / panelPowerKwp));
  const maxCount = Math.max(minCount, Math.floor((MAX_RECOMMENDED_KWP + 1e-9) / panelPowerKwp));
  // The array aims at the motivated size (consumption parity, capped by the
  // connection at the absolute DC/AC ceiling) instead of the profile
  // selector's narrow DC/AC window, and never below the profile selection.
  // With hourly data the loss rule removes panels until DC/AC and clipping
  // both pass; without it the reserve rule checks DC/AC only.
  const motivatedKwp = Math.min(sizing.referenceKwp, acCeilingKw * ABSOLUTE_MAX_DC_AC_RATIO);
  const motivatedCount = Math.round(motivatedKwp / panelPowerKwp + 1e-9);
  const targetCount = Math.min(
    maxCount,
    Math.max(minCount, selection.best.panelCount, motivatedCount),
  );
  const connectionInverters = inverterOptions.filter((o) => o.totalAcKw <= acCeilingKw + 1e-9);
  const candidateFor = (count: number, option: (typeof inverterOptions)[number]) =>
    evaluateSystemCandidate({
      panelCount: count,
      panelPowerKwp,
      inverterKw: option.totalAcKw,
      unitKw: option.unitKw,
      unitCount: option.unitCount,
      targetKwp: sizing.recommendedKwp,
      targetRange: targetDcAcRange,
      monthlyKwhPerKwp: input.resource.monthlyKwhPerKwp,
      annualConsumptionKwh: input.consumption.annualKwh,
      monthlyConsumptionKwh: input.consumption.monthlyKwh,
      solarSeasonProductionShare,
    });
  let reserveSized = false;
  if (input.hourlySeries && input.hourlySeries.hourly.length > 0) {
    const lossBased = selectLossBasedSystem({
      targetPanelCount: targetCount,
      minPanelCount: minCount,
      panelPowerKwp,
      inverters: connectionInverters,
      series: input.hourlySeries,
    });
    const candidate = lossBased ? candidateFor(lossBased.panelCount, lossBased.option) : null;
    if (lossBased && candidate) {
      best = candidate;
      lossClipping = lossBased.clipping;
      inverterChoice = { rule: "loss", smallerAlternative: lossBased.smallerAlternative };
    }
  } else if (targetCount > selection.best.panelCount) {
    // No hourly data: same array target, DC/AC checked only. The rule stays
    // "profile" so no clipping claim is shown for an unmodelled system.
    const reserve = selectRatioBasedSystem({
      targetPanelCount: targetCount,
      minPanelCount: selection.best.panelCount + 1,
      panelPowerKwp,
      inverters: connectionInverters,
      preferredMaxDcAcRatio: targetDcAcRange.max,
    });
    const candidate = reserve ? candidateFor(reserve.panelCount, reserve.option) : null;
    if (candidate) {
      best = candidate;
      reserveSized = true;
    }
  }
  if (inverterChoice.rule === "profile") {
    const miss = reserveSized
      ? best.dcAcRatio < targetDcAcRange.min - 1e-9
        ? "below"
        : best.dcAcRatio > targetDcAcRange.max + 1e-9
          ? "above"
          : null
      : selection.withinTargetRange
        ? null
        : selection.targetRangeMiss;
    if (miss) notes.push(miss === "below" ? "dc-ac-below-target" : "dc-ac-above-target");
  }

  const inverterKw = best.inverterKw;
  const panelCount = best.panelCount;
  // Physical source of truth: panelCount x panelPowerKwp. Everything below
  // (production, economics, presentation, PDF) uses this exact value.
  const installedKwp = best.installedKwp;

  let sizingBasis: SizingBasis = "consumption";
  if (sizing.limitedByGrid) {
    sizingBasis = pvLimitBinding === "connection-capacity" ? "grid-limit" : "pv-rule-limit";
  }
  if (installedKwp < sizing.recommendedKwp - 1e-9) sizingBasis = "inverter-limit";
  if (
    installedKwp <= MIN_RECOMMENDED_KWP + panelPowerKwp + 1e-9 &&
    sizing.referenceKwp < MIN_RECOMMENDED_KWP
  ) {
    sizingBasis = "minimum-size";
  }
  if (installedKwp >= MAX_RECOMMENDED_KWP - panelPowerKwp - 1e-9) sizingBasis = "maximum-size";

  // The smallest commercially available inverter sets a practical floor, so a
  // very small target can only be met by a noticeably larger array. The note
  // therefore requires BOTH that the floor is actually binding (the smallest
  // inverter was chosen) and that the array clearly overshoots the target -
  // otherwise ordinary panel quantisation would trip it for normal households.
  const smallestInverterKw = Math.min(...inverterOptions.map((o) => o.totalAcKw));
  if (
    inverterKw <= smallestInverterKw + 1e-9 &&
    installedKwp > sizing.recommendedKwp * MINIMUM_SIZE_NOTE_FACTOR + 1e-9
  ) {
    notes.push("minimum-system-size");
  }
  if (input.consumption.annualKwh < MIN_PLAUSIBLE_ANNUAL_CONSUMPTION_KWH) {
    notes.push("consumption-below-minimum");
  }

  // Simplified/fast-track process threshold (e.g. GB G98 at 3.68 kW). This is
  // an INFORMATION limit, never a technical cap: a larger system stays
  // recommendable, the consumer just needs the full application.
  const simplifiedProcessLimitKw = input.electrical.simplifiedProcessLimitKw ?? null;
  const aboveSimplifiedProcessLimit =
    simplifiedProcessLimitKw != null && inverterKw > simplifiedProcessLimitKw + 1e-9;
  if (aboveSimplifiedProcessLimit) notes.push("above-simplified-process-limit");


  let recommendationReason: RecommendationReason = `profile-${consumptionProfile.category}` as RecommendationReason;
  if (consumptionProfile.category === "unknown") recommendationReason = "profile-unknown";
  if (sizingBasis === "grid-limit" || sizingBasis === "pv-rule-limit") {
    recommendationReason = "grid-limit";
  }
  if (sizingBasis === "minimum-size") recommendationReason = "minimum-size";
  if (sizingBasis === "maximum-size") recommendationReason = "maximum-size";

  // Inverter clipping: the array's hourly output above the inverter's rated AC
  // power cannot reach the grid. It is only applied when a real hourly model
  // exists for THIS location, orientation and DC/AC ratio — never approximated.
  const unclippedMonthlyProductionKwh = best.monthlyProductionKwh;
  const unclippedAnnualProductionKwh = best.annualProductionKwh;
  const selectedDcAcRatio = dcAcRatio(installedKwp, inverterKw);
  const clippingModel =
    lossClipping ??
    (input.clipping && clippingModelMatchesRatio(input.clipping, selectedDcAcRatio)
      ? input.clipping
      : null);
  const clippingApplied = clippingModel
    ? applyClippingLoss(unclippedMonthlyProductionKwh, clippingModel.monthlyLossShare)
    : null;
  const monthlyProductionKwh =
    clippingApplied?.monthlyProductionKwh ?? unclippedMonthlyProductionKwh;
  const annualProductionKwh = clippingApplied
    ? monthlyProductionKwh.reduce((sum, value) => sum + value, 0)
    : unclippedAnnualProductionKwh;
  const clipping: ClippingOutcome = {
    // Below a DC/AC ratio of 1 the array can never reach the inverter's rated
    // AC power, so there is nothing to clip — that is not a missing model.
    applicable: selectedDcAcRatio > 1 + 1e-9,
    modelled: clippingApplied !== null,
    lossShare:
      clippingApplied && unclippedAnnualProductionKwh > 0
        ? clippingApplied.clippedKwh / unclippedAnnualProductionKwh
        : 0,
    clippedKwh: clippingApplied?.clippedKwh ?? 0,
    unclippedAnnualProductionKwh,
    dataSource: clippingApplied ? (clippingModel?.dataSource ?? null) : null,
    year: clippingApplied ? (clippingModel?.year ?? null) : null,
  };
  notes.push(
    !clipping.applicable
      ? "clipping-not-applicable"
      : clipping.modelled
        ? "clipping-modelled"
        : "clipping-not-modelled",
  );

  // Self-consumption is estimated AFTER the system size is known: the share
  // depends on production/consumption, so it can only be resolved here. The
  // sizing engine above never sees it.
  // Profile is a standard (schablon) adjustment of the modelled share only; a
  // missing value behaves exactly like before ("mixed", factor 1).
  const loadProfileClass: LoadProfileClass = input.loadProfileClass ?? "mixed";

  const shareForProduction = (productionKwh: number): number =>
    resolveSelfConsumptionShare({
      annualProductionKwh: productionKwh,
      annualConsumptionKwh: input.consumption.annualKwh,
      userShare: input.selfConsumptionShare,
      userSet: input.selfConsumptionShareIsUserSet ?? false,
      // Scale the monthly shape with the year's production so the monthly
      // upper bound stays consistent with the degraded annual figure.
      monthlyProductionKwh:
        annualProductionKwh > 0
          ? monthlyProductionKwh.map((v) => v * (productionKwh / annualProductionKwh))
          : monthlyProductionKwh,
      monthlyConsumptionKwh: input.consumption.monthlyKwh ?? null,
      profileClass: loadProfileClass,
    }).share;

  const selfConsumptionEstimate = resolveSelfConsumptionShare({
    annualProductionKwh,
    annualConsumptionKwh: input.consumption.annualKwh,
    userShare: input.selfConsumptionShare,
    userSet: input.selfConsumptionShareIsUserSet ?? false,
    monthlyProductionKwh,
    monthlyConsumptionKwh: input.consumption.monthlyKwh ?? null,
    profileClass: loadProfileClass,
  });

  // Estimated/unknown months remain useful in automatic mode, but are only
  // advisory for a manual share. The same policy applies in every lifetime year.
  const monthlyIsEstimated = input.consumption.isEstimated === true ||
    isEstimatedConsumption(input.consumption.inputType);
  const advisoryOnly = selfConsumptionEstimate.source === "user-override" && monthlyIsEstimated;
  const monthlyOverlapKwhForProduction = (productionKwh: number): number | null => {
    if (advisoryOnly) return null;
    const monthly = input.consumption.monthlyKwh ?? null;
    if (!monthly) return null;
    const scale = annualProductionKwh > 0 ? productionKwh / annualProductionKwh : 1;
    return monthlyOverlapCapKwh(
      monthlyProductionKwh.map((v) => v * scale),
      monthly,
    );
  };

  // Self-consumption is capped by what the household actually uses, so the
  // energy amount — not just the displayed percentage — stays physical.
  const split = splitProduction(
    annualProductionKwh,
    selfConsumptionEstimate.share,
    input.consumption.annualKwh,
    monthlyOverlapKwhForProduction(annualProductionKwh),
  );

  // The source follows how the value was determined: an explicit user choice is
  // always an override, otherwise the value is modelled (simulated), never a
  // flat standard assumption.
  const selfConsumptionSummary = summariseSelfConsumption({
    split,
    annualProductionKwh,
    annualConsumptionKwh: input.consumption.annualKwh,
    source: selfConsumptionEstimate.source,
  });



  // null means "unknown" and must never silently become 0. It is only mapped to
  // 0 for the internal arithmetic, and every total that depends on a missing
  // value is flagged as incomplete via `availability` below.
  const selfConsumedKnown = input.economics.selfConsumedValuePerKwh != null;
  const exportKnown = input.economics.exportValuePerKwh != null;
  const gridCompensationEnabled = input.economics.gridCompensationEnabled ?? false;
  const gridCompensationKnown =
    gridCompensationEnabled && input.economics.gridCompensationPerKwh != null;
  const installationCostKnown = input.economics.installationCostPerKwp != null;

  const availability: EconomicsAvailability = {
    selfConsumedValue: selfConsumedKnown ? "available" : "missing",
    exportValue: exportKnown ? "available" : "missing",
    installationCost: installationCostKnown ? "available" : "missing",
    gridCompensation: !gridCompensationEnabled
      ? "not-applicable"
      : gridCompensationKnown
        ? "available"
        : "missing",
    totalsComplete: selfConsumedKnown && exportKnown,
  };

  // Negative prices are rejected at the calculation layer, not only in the UI.
  const selfConsumedValuePerKwh = nonNegative(input.economics.selfConsumedValuePerKwh ?? 0);
  const exportValuePerKwh = nonNegative(input.economics.exportValuePerKwh ?? 0);

  const economics = calculateEconomicValue({
    selfConsumptionKwh: split.selfConsumptionKwh,
    exportedKwh: split.exportedKwh,
    selfConsumedValuePerKwh,
    exportValuePerKwh,
  });
  if (!availability.totalsComplete || input.economics.valuesMissing) {
    notes.push("economic-values-missing");
  }
  if (availability.selfConsumedValue === "missing") notes.push("self-consumed-value-missing");
  if (availability.exportValue === "missing") notes.push("export-value-missing");
  // Installation cost is optional (the budget comes from the payback target),
  // so a missing value is not flagged as a calculation gap.

  if (input.resource.orientationAssumed) notes.push("orientation-assumed");
  if (input.resource.tiltAssumed) notes.push("tilt-assumed");
  if (input.consumption.monthlyKwh) {
    notes.push(
      monthlyIsEstimated
        ? "monthly-consumption-estimated"
        : "monthly-consumption-provided",
    );
  }

  // Single source of truth for every presented economic figure: UI, the
  // investment level and the PDF all read these same rounded values.
  const presentation = buildPresentationValues({
    annualProductionKwh,
    selfConsumptionKwh: split.selfConsumptionKwh,
    selfConsumptionShare: split.selfConsumptionShare,
    requestedSelfConsumptionShare: clampShare(selfConsumptionEstimate.share),
    annualConsumptionKwh: input.consumption.annualKwh,
    maxAcPowerKw,
    selfConsumptionValue: economics.selfConsumptionValue,
    exportValue: economics.exportValue,
    capBinding: split.capBinding,
    monthlyConsumptionIsEstimated: monthlyIsEstimated,
    estimatedMonthlyDeviation: advisoryOnly && (() => {
      const overlap = monthlyOverlapCapKwh(monthlyProductionKwh, input.consumption.monthlyKwh);
      return overlap !== null && split.selfConsumptionKwh > overlap + 1e-9;
    })(),
  });

  // Year-by-year economics (degradation + electricity price scenario).
  const lifetimeParams: LifetimeProjectionParams = {
    firstYearProductionKwh: annualProductionKwh,
    selfConsumptionShare: selfConsumptionEstimate.share,
    // A user override is a stated assumption and stays constant over the
    // period; the modelled share is re-resolved each year from that year's
    // degraded production.
    selfConsumptionShareForProduction:
      selfConsumptionEstimate.source === "user-override" ? undefined : shareForProduction,
    annualConsumptionKwh: input.consumption.annualKwh,
    monthlyOverlapKwhForProduction,
    selfConsumedValuePerKwh,
    exportValuePerKwh,
    annualDegradationRate: input.annualDegradationRate,
    annualPriceChangeRate: input.annualPriceChangeRate,
  };
  const lifetime = buildLifetimeProjection(lifetimeParams);

  // Investment level, lifetime totals and payback scenarios are built on the
  // UNROUNDED year values. Rounding happens only at presentation time, so a
  // very small first-year value can never scale (or zero out) the projection.
  const unroundedAnnualEconomicValue = economics.selfConsumptionValue + economics.exportValue;
  const lifetimeValues = lifetime.years.map((year) => year.economicValue);

  const investmentResult = calculateMaxInvestment(
    unroundedAnnualEconomicValue,
    input.acceptedPaybackYears,
    input.quotePrice,
    lifetimeValues,
  );

  // Lifetime totals consistent with the investment level: the same unrounded
  // year values that back `maxInvestment` are also the value numerator.
  const totalLifetimeEconomicValue = lifetimeValues.reduce((sum, value) => sum + value, 0);



  const gridProfileStatus = input.electrical.gridProfileStatus ?? "verified";
  if (gridProfileStatus !== "verified") notes.push(`grid-profile-${gridProfileStatus}`);

  const result: CalculationResult = {
    location: input.location,
    resource: input.resource,
    installedKwp,
    panelCount,
    panelPowerKwp,
    sizingBasis,
    inverterKw,
    inverterUnitKw: best.unitKw,
    inverterUnitCount: best.unitCount,
    inverterCatalogId: inverterCatalog.id,
    maxAcPowerKw,
    /** The grid connection's AC ceiling — a grid limit, not an inverter spec. */
    gridConnectionLimitKw: maxAcPowerKw,
    pvPowerLimitKw: acCeilingKw,
    pvLimitBinding,
    pvRulesStatus: input.electrical.pvRulesStatus ?? "generic",
    simplifiedProcessLimitKw,
    aboveSimplifiedProcessLimit,
    busbarBasis: input.electrical.busbarBasis ?? null,
    dcAcRatio: dcAcRatio(installedKwp, inverterKw),
    oversizingPercent: oversizingPercent(installedKwp, inverterKw),
    targetDcAcRange,
    consumptionProfile,
    recommendationReason,
    monthlyProductionKwh,
    annualProductionKwh,
    clipping,
    inverterChoice,
    consumption: { ...input.consumption, isEstimated: monthlyIsEstimated },
    selfConsumption: { share: split.selfConsumptionShare, kwh: split.selfConsumptionKwh },
    exported: { share: split.exportShare, kwh: split.exportedKwh },
    ...selfConsumptionSummary,
    loadProfileClass,
    economics: {
      currency: input.economics.currency,
      selfConsumedValuePerKwh,
      exportValuePerKwh,
      ...economics,
      selfConsumedValueSource: input.economics.selfConsumedValueSource ?? "standard-value",
      exportValueSource: input.economics.exportValueSource ?? "standard-value",
      availability,
      gridCompensationPerKwh: gridCompensationKnown
        ? (input.economics.gridCompensationPerKwh ?? null)
        : null,
      installationCostPerKwp: input.economics.installationCostPerKwp ?? null,
    },
    mainFuseAmp: input.electrical.connection
      ? input.electrical.connection.type === "amperage"
        ? input.electrical.connection.amperageA
        : null
      : mainFuseAmp,
    connection: input.electrical.connection ?? null,
    grid: {
      voltageV: gridVoltageV,
      phases: gridPhases,
      serviceType,
      kwPerAmp,
      frequencyHz: input.electrical.gridFrequencyHz ?? DEFAULT_GRID_FREQUENCY_HZ,
      profileStatus: gridProfileStatus,
      profileConfirmed:
        gridProfileStatus === "verified" || input.electrical.gridProfileConfirmed === true,
    },
    lifetime,
    investment: investmentResult,
    investmentScenarios: buildPaybackScenarios({
      annualEconomicValue: unroundedAnnualEconomicValue,
      acceptedPaybackYears: input.acceptedPaybackYears,
      annualValues: lifetimeValues,

      minYears: MIN_PAYBACK_YEARS,
      maxYears: MAX_PAYBACK_YEARS,
    }),
    productionCost: calculateProductionCost({
      // Works in every market: no CAPEX database, no quote required. The
      // investment level comes from the engine's max justifiable investment,
      // the value side from the same lifetime years.
      maxInvestment: investmentResult.maxInvestment,
      totalProductionKwh: lifetime.totalProductionKwh,
      totalEconomicValue: totalLifetimeEconomicValue,
      periodYears: lifetime.periodYears,
      selfConsumptionShare: split.selfConsumptionShare,
      quotePrice: investmentResult.quotePrice,
    }),
    economicsStatus: availability.totalsComplete ? "complete" : "incomplete",
    presentation,
    // Paid-report sensitivity tables. Only present on calculations made after
    // the feature existed, so earlier purchased reports render unchanged.
    ...(availability.totalsComplete
      ? { sensitivity: buildSensitivityAnalysis(lifetimeParams, input.acceptedPaybackYears) }
      : {}),
    calculationVersion: CALCULATION_VERSION,
    calculatedAt: new Date().toISOString(),
    notes,
  };

  // Mandatory gate 2: a broken invariant must surface, never ship as a result.
  const resultIssues = validateCalculationResult(result);
  if (resultIssues.length > 0) throw new CalculationValidationError(resultIssues, "result");

  return result;
}

/**
 * Explicit, non-throwing entry point. Callers that render UI use this so an
 * invalid state produces a visible error instead of a credible-looking result.
 */
export function runCalculation(input: CalculationInput): CalculationOutcome {
  try {
    return { status: "success", result: calculateSolarSystem(input) };
  } catch (error) {
    if (error instanceof GridTooSmallError) {
      return {
        status: "grid-too-small",
        maxAcPowerKw: error.maxAcPowerKw,
        minimumSupportedInverterKw: error.minimumSupportedInverterKw,
      };
    }
    if (error instanceof CalculationValidationError) {
      const phase = error.message.startsWith("Calculation input") ? "input" : "result";
      return { status: "validation-error", phase, issues: error.issues };
    }
    throw error;
  }
}
