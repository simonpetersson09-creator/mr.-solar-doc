import { describe, expect, it } from "vitest";

import { calculateSolarSystem } from "./engine";
import type { CalculationInput } from "./types";
import { MARKETS } from "@/config/markets";
import {
  MAX_CUSTOM_PRICE_CHANGE_PERCENT,
  MIN_CUSTOM_PRICE_CHANGE_PERCENT,
} from "@/config/constants";

const MONTHLY_KWH_PER_KWP = [22, 45, 90, 121, 140, 137, 133, 111, 74, 41, 19, 5];

function makeInput(overrides: Partial<CalculationInput> = {}): CalculationInput {
  const market = MARKETS["SE"]!;
  return {
    location: {
      address: "Testgatan 1, Stockholm",
      latitude: 59.33,
      longitude: 18.07,
      countryCode: "SE",
      region: "Stockholm",
    },
    resource: {
      annualKwhPerKwp: MONTHLY_KWH_PER_KWP.reduce((a, b) => a + b, 0),
      monthlyKwhPerKwp: MONTHLY_KWH_PER_KWP,
      orientation: "south",
      tiltDegrees: 30,
      orientationAssumed: false,
      tiltAssumed: false,
      dataSource: "PVGIS test",
      calculationDate: "2026-01-01",
    },
    consumption: { annualKwh: 18_000, monthlyKwh: null },
    electrical: { mainFuseAmp: 25, kwPerAmp: market.kwPerAmp },
    economics: { selfConsumedValuePerKwh: 1.44, exportValuePerKwh: 0.6, currency: "SEK" },
    selfConsumptionShare: 0.5,
    selfConsumptionShareIsUserSet: true,
    acceptedPaybackYears: 12,
    annualPriceChangeRate: 0.02,
    inverterSizesKw: market.inverterSizesKw,
    ...overrides,
  };
}

describe("sensitivity analysis", () => {
  it("base row of every table equals the ordinary result exactly", () => {
    for (const input of [makeInput(), makeInput({ selfConsumptionShareIsUserSet: false })]) {
      const result = calculateSolarSystem(input);
      const s = result.sensitivity!;
      for (const rows of [s.selfConsumption, s.electricityPrice, s.priceGrowth]) {
        const base = rows.filter((row) => row.base);
        expect(base).toHaveLength(1);
        expect(base[0]!.firstYearValue).toBe(result.lifetime.years[0]!.economicValue);
        expect(base[0]!.maxInvestment).toBe(result.investment.maxInvestment);
        expect(base[0]!.maxInvestmentRounded).toBe(result.investment.maxInvestmentRounded);
        expect(base[0]!.delta).toBe(0);
      }
      expect(s.selfConsumption.find((row) => row.base)!.actual).toBeCloseTo(
        result.selfConsumption.share,
        12,
      );
      expect(s.priceGrowth.find((row) => row.base)!.actual).toBe(0.02);
    }
  });

  it("changes self-consumption by -20, -10, +10 and +20 percentage points", () => {
    const s = calculateSolarSystem(makeInput()).sensitivity!;
    expect(s.selfConsumption.map((row) => Math.round(row.actual * 100))).toEqual([
      30, 40, 50, 60, 70,
    ]);
    // Bought electricity is worth more than sold, so more self-use is worth more.
    const values = s.selfConsumption.map((row) => row.firstYearValue);
    expect([...values].sort((a, b) => a - b)).toEqual(values);
  });

  it("keeps self-consumption physical and drops duplicate rows", () => {
    // 5 % base: -10 and -20 points both end at 0 %, which is shown once.
    const low = calculateSolarSystem(makeInput({ selfConsumptionShare: 0.05 })).sensitivity!;
    expect(low.selfConsumption.map((row) => Math.round(row.actual * 100))).toEqual([
      0, 5, 15, 25,
    ]);

    // Small consumption: the share can never exceed what the household uses.
    const input = makeInput({
      consumption: { annualKwh: 3_000, monthlyKwh: null },
      selfConsumptionShare: 0.85,
    });
    const result = calculateSolarSystem(input);
    const ceiling = Math.min(1, 3_000 / result.annualProductionKwh);
    const capped = result.sensitivity!.selfConsumption;
    for (const row of capped) {
      expect(row.actual).toBeGreaterThanOrEqual(0);
      expect(row.actual).toBeLessThanOrEqual(ceiling + 1e-9);
    }
    const shown = capped.map((row) => Math.round(row.actual * 100));
    expect(new Set(shown).size).toBe(shown.length);
    expect(capped.filter((row) => row.base)).toHaveLength(1);
  });

  it("scales both electricity values proportionally", () => {
    const result = calculateSolarSystem(makeInput());
    const rows = result.sensitivity!.electricityPrice;
    expect(rows.map((row) => row.actual)).toEqual([0.7, 0.85, 1, 1.15, 1.3]);
    for (const row of rows) {
      expect(row.firstYearValue).toBeCloseTo(
        result.lifetime.years[0]!.economicValue * row.actual,
        6,
      );
      expect(row.maxInvestment).toBeCloseTo(result.investment.maxInvestment * row.actual, 6);
    }
  });

  it("changes the annual price development without touching year 1", () => {
    const result = calculateSolarSystem(makeInput());
    const rows = result.sensitivity!.priceGrowth;
    expect(rows.map((row) => Math.round(row.actual * 1000) / 1000)).toEqual([
      -0.02, 0, 0.02, 0.04, 0.06,
    ]);
    for (const row of rows) {
      expect(row.firstYearValue).toBeCloseTo(result.lifetime.years[0]!.economicValue, 9);
    }
    const investments = rows.map((row) => row.maxInvestment);
    expect([...investments].sort((a, b) => a - b)).toEqual(investments);
  });

  it("respects the allowed price development range and drops duplicates", () => {
    const min = MIN_CUSTOM_PRICE_CHANGE_PERCENT / 100;
    const max = MAX_CUSTOM_PRICE_CHANGE_PERCENT / 100;
    const atMin = calculateSolarSystem(makeInput({ annualPriceChangeRate: min })).sensitivity!;
    expect(atMin.priceGrowth.map((row) => Math.round(row.actual * 100))).toEqual([-10, -8, -6]);
    expect(atMin.priceGrowth[0]!.base).toBe(true);

    const nearMax = calculateSolarSystem(
      makeInput({ annualPriceChangeRate: max - 0.03 }),
    ).sensitivity!;
    expect(nearMax.priceGrowth.map((row) => Math.round(row.actual * 100))).toEqual([
      13, 15, 17, 19, 20,
    ]);
  });

  it("is omitted when the economics are incomplete", () => {
    const result = calculateSolarSystem(
      makeInput({
        economics: { selfConsumedValuePerKwh: null, exportValuePerKwh: 0.6, currency: "SEK" },
      }),
    );
    expect(result.economicsStatus).toBe("incomplete");
    expect(result.sensitivity).toBeUndefined();
  });
});
