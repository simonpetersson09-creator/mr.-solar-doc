/**
 * Sensitivity analysis for the paid report.
 *
 * Re-runs the SAME lifetime projection and investment model as the ordinary
 * result with exactly one parameter group changed at a time. Nothing here
 * feeds back into sizing or the ordinary figures: the base row of every table
 * is produced from the unchanged parameters and is therefore identical to the
 * report's ordinary result.
 */

import {
  MAX_CUSTOM_PRICE_CHANGE_PERCENT,
  MIN_CUSTOM_PRICE_CHANGE_PERCENT,
} from "@/config/constants";
import { buildLifetimeProjection } from "./degradation";
import { calculateMaxInvestment } from "./payback";
import { clampShare, splitProduction } from "./self-consumption";

export type LifetimeProjectionParams = Parameters<typeof buildLifetimeProjection>[0];

export interface SensitivityRow {
  /** True for the customer's own, unchanged scenario. */
  base: boolean;
  /**
   * Actual value of the changed parameter: effective year-1 self-consumption
   * share (0..1), price factor (1 = today's prices) or annual price change
   * rate (0.02 = +2 %/year).
   */
  actual: number;
  /** `actual` minus the base row's `actual` (0 for the base row). */
  delta: number;
  /** Unrounded economic value in year 1. */
  firstYearValue: number;
  /** Unrounded maximum investment at the selected payback time. */
  maxInvestment: number;
  /** Same consumer rounding as the ordinary result. */
  maxInvestmentRounded: number;
}

export interface SensitivityAnalysis {
  acceptedPaybackYears: number;
  selfConsumption: SensitivityRow[];
  electricityPrice: SensitivityRow[];
  priceGrowth: SensitivityRow[];
}

/** Percentage-point steps for the self-consumption share. */
export const SELF_CONSUMPTION_STEPS = [-0.2, -0.1, 0, 0.1, 0.2] as const;
/** Relative steps applied to both the bought and the sold electricity value. */
export const ELECTRICITY_PRICE_STEPS = [-0.3, -0.15, 0, 0.15, 0.3] as const;
/** Percentage-point steps for the annual electricity price development. */
export const PRICE_GROWTH_STEPS = [-0.04, -0.02, 0, 0.02, 0.04] as const;

const MIN_PRICE_CHANGE_RATE = MIN_CUSTOM_PRICE_CHANGE_PERCENT / 100;
const MAX_PRICE_CHANGE_RATE = MAX_CUSTOM_PRICE_CHANGE_PERCENT / 100;

function evaluate(params: LifetimeProjectionParams, paybackYears: number) {
  const projection = buildLifetimeProjection(params);
  const values = projection.years.map((year) => year.economicValue);
  const first = projection.years[0];
  const firstYearValue = first?.economicValue ?? 0;
  const investment = calculateMaxInvestment(firstYearValue, paybackYears, null, values);
  return {
    firstYearValue,
    maxInvestment: investment.maxInvestment,
    maxInvestmentRounded: investment.maxInvestmentRounded,
    effectiveShare:
      first && first.productionKwh > 0 ? first.selfConsumptionKwh / first.productionKwh : 0,
  };
}

/**
 * Keeps the base row and every scenario whose actual value differs (at the
 * precision shown in the report) from the base and from the rows before it.
 */
function distinct(rows: SensitivityRow[], precision: number): SensitivityRow[] {
  const key = (row: SensitivityRow) => Math.round(row.actual * precision);
  const base = rows.find((row) => row.base);
  const seen = new Set<number>(base ? [key(base)] : []);
  return rows
    .filter((row) => {
      if (row.base) return true;
      const k = key(row);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.actual - b.actual);
}

export function buildSensitivityAnalysis(
  base: LifetimeProjectionParams,
  acceptedPaybackYears: number,
): SensitivityAnalysis {
  const baseResult = evaluate(base, acceptedPaybackYears);
  const baseRate = Number.isFinite(base.annualPriceChangeRate ?? 0)
    ? (base.annualPriceChangeRate ?? 0)
    : 0;

  // Effective (physically capped) share the ordinary result uses for a given
  // year's production. Scenarios offset this share, and the same caps are then
  // applied again inside the projection.
  const effectiveBaseShare = (productionKwh: number): number =>
    splitProduction(
      productionKwh,
      base.selfConsumptionShareForProduction?.(productionKwh) ?? base.selfConsumptionShare,
      base.annualConsumptionKwh,
      base.monthlyOverlapKwhForProduction?.(productionKwh) ?? null,
    ).selfConsumptionShare;

  const selfConsumption = SELF_CONSUMPTION_STEPS.map((step): SensitivityRow => {
    if (step === 0) {
      return { base: true, actual: baseResult.effectiveShare, delta: 0, ...pick(baseResult) };
    }
    const scenario = evaluate(
      {
        ...base,
        selfConsumptionShare: clampShare(
          effectiveBaseShare(base.firstYearProductionKwh) + step,
        ),
        selfConsumptionShareForProduction: (productionKwh) =>
          clampShare(effectiveBaseShare(productionKwh) + step),
      },
      acceptedPaybackYears,
    );
    return {
      base: false,
      actual: scenario.effectiveShare,
      delta: scenario.effectiveShare - baseResult.effectiveShare,
      ...pick(scenario),
    };
  });

  const electricityPrice = ELECTRICITY_PRICE_STEPS.map((step): SensitivityRow => {
    if (step === 0) return { base: true, actual: 1, delta: 0, ...pick(baseResult) };
    const factor = 1 + step;
    const scenario = evaluate(
      {
        ...base,
        selfConsumedValuePerKwh: base.selfConsumedValuePerKwh * factor,
        exportValuePerKwh: base.exportValuePerKwh * factor,
      },
      acceptedPaybackYears,
    );
    return { base: false, actual: factor, delta: step, ...pick(scenario) };
  });

  const priceGrowth = PRICE_GROWTH_STEPS.map((step): SensitivityRow => {
    if (step === 0) return { base: true, actual: baseRate, delta: 0, ...pick(baseResult) };
    const rate = Math.min(
      MAX_PRICE_CHANGE_RATE,
      Math.max(MIN_PRICE_CHANGE_RATE, baseRate + step),
    );
    const scenario = evaluate({ ...base, annualPriceChangeRate: rate }, acceptedPaybackYears);
    return { base: false, actual: rate, delta: rate - baseRate, ...pick(scenario) };
  });

  return {
    acceptedPaybackYears,
    // Shares are shown as whole percent, rates with one decimal.
    selfConsumption: distinct(selfConsumption, 100),
    electricityPrice: distinct(electricityPrice, 100),
    priceGrowth: distinct(priceGrowth, 1000),
  };
}

function pick(value: ReturnType<typeof evaluate>) {
  return {
    firstYearValue: value.firstYearValue,
    maxInvestment: value.maxInvestment,
    maxInvestmentRounded: value.maxInvestmentRounded,
  };
}
