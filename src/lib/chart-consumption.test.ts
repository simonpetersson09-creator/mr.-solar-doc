import { describe, expect, it } from "vitest";

import type { CalculationResult } from "@/lib/calc/types";
import { chartConsumptionIsEstimated, chartMonthlyConsumption } from "./chart-consumption";

function resultWith(
  consumption: Partial<CalculationResult["consumption"]>,
  latitude = 59.33,
): CalculationResult {
  return {
    location: { address: "x", latitude, longitude: 18, countryCode: "SE", region: null },
    consumption: { annualKwh: 18_000, monthlyKwh: null, ...consumption },
  } as unknown as CalculationResult;
}

describe("consumption bars in the monthly chart", () => {
  it("shows the months the calculation used, unchanged", () => {
    const months = [2000, 1900, 1700, 1500, 1200, 1000, 1000, 1000, 1300, 1600, 1800, 2000];
    const result = resultWith({ monthlyKwh: months, isEstimated: false });
    expect(chartMonthlyConsumption(result)).toBe(months);
    expect(chartConsumptionIsEstimated(result)).toBe(false);
  });

  it("spreads an annual-only figure over the year and marks it as estimated", () => {
    const result = resultWith({ monthlyKwh: null, inputType: "annual-only" });
    const months = chartMonthlyConsumption(result)!;
    expect(months).toHaveLength(12);
    expect(months.reduce((a, b) => a + b, 0)).toBeCloseTo(18_000, 6);
    // Cold-climate site: winter use is higher than summer use.
    expect(months[0]!).toBeGreaterThan(months[6]!);
    expect(chartConsumptionIsEstimated(result)).toBe(true);
  });

  it("puts the estimated winter peak in mid-year south of the equator", () => {
    const months = chartMonthlyConsumption(resultWith({}, -41.29))!;
    expect(months[6]!).toBeGreaterThan(months[0]!);
  });

  it("shows no consumption bars without an annual figure", () => {
    expect(chartMonthlyConsumption(resultWith({ annualKwh: 0 }))).toBeNull();
  });
});
