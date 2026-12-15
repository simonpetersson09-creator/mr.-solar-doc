import { getMarketConfig } from "@/config/markets";
import { estimateMonthlyConsumption } from "@/lib/calc/consumption-shape";
import type { CalculationResult } from "@/lib/calc/types";

/**
 * Monthly consumption for the production/consumption chart (result page and
 * PDF). Presentation only: the calculation is never fed from this.
 *
 * Uses the months the calculation was made with. A calculation saved with an
 * annual figure only has none, so the annual figure is spread with the same
 * location-based estimate step 3 uses, and the chart is labelled as estimated.
 */
export function chartMonthlyConsumption(result: CalculationResult): number[] | null {
  const stored = result.consumption.monthlyKwh;
  if (stored && stored.length === 12) return stored;
  const annual = result.consumption.annualKwh;
  if (!Number.isFinite(annual) || annual <= 0) return null;
  return estimateMonthlyConsumption(
    annual,
    result.consumption.shape ?? "default",
    getMarketConfig(result.location.countryCode).defaultConsumptionWeights,
    result.location.latitude,
  );
}

/** True when the chart's consumption bars are an estimate, not entered months. */
export function chartConsumptionIsEstimated(result: CalculationResult): boolean {
  const stored = result.consumption.monthlyKwh;
  if (!stored || stored.length !== 12) return true;
  return result.consumption.isEstimated === true;
}
