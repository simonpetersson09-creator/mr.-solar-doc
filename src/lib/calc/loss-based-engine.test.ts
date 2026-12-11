import { describe, expect, it } from "vitest";
import { calculateSolarSystem } from "./engine";
import { MARKETS } from "@/config/markets";
import type { CalculationInput } from "./types";
import type { HourlySeries } from "./loss-based-inverter";

const MONTHLY = [22, 45, 90, 121, 140, 137, 133, 111, 74, 41, 19, 5];

function hourly(peakW: number): HourlySeries {
  const rows = [];
  for (let m = 1; m <= 12; m += 1)
    for (let d = 1; d <= 30; d += 1)
      for (let h = 0; h < 24; h += 1)
        rows.push({
          time: `2020${String(m).padStart(2, "0")}${String(d).padStart(2, "0")}:${String(h).padStart(2, "0")}10`,
          powerW: h >= 8 && h < 16 ? (h === 12 ? peakW : peakW / 2) : 0,
        });
  return { hourly: rows, dataSource: "test", year: 2020 };
}

function input(overrides: Partial<CalculationInput> = {}): CalculationInput {
  const market = MARKETS["SE"]!;
  return {
    location: { address: "Testgatan 1", latitude: 59.33, longitude: 18.07, countryCode: "SE", region: "Stockholm" },
    resource: {
      annualKwhPerKwp: MONTHLY.reduce((a, b) => a + b, 0),
      monthlyKwhPerKwp: MONTHLY,
      orientation: "south",
      tiltDegrees: 30,
      orientationAssumed: false,
      tiltAssumed: false,
      dataSource: "PVGIS test",
      calculationDate: "2026-01-01",
    },
    consumption: { annualKwh: 9_500, monthlyKwh: null },
    electrical: { mainFuseAmp: 25, kwPerAmp: market.kwPerAmp },
    economics: { selfConsumedValuePerKwh: 1.5, exportValuePerKwh: 0.5, currency: "SEK" },
    selfConsumptionShare: 0.5,
    acceptedPaybackYears: 12,
    inverterSizesKw: market.inverterSizesKw,
    ...overrides,
  };
}

describe("engine with hourly data", () => {
  it("keeps the profile rule without hourly data", () => {
    expect(calculateSolarSystem(input()).inverterChoice?.rule).toBe("profile");
  });

  it("uses the loss rule: same array, inverter within 30 % and <= 1 % modelled clipping", () => {
    const before = calculateSolarSystem(input());
    const after = calculateSolarSystem(input({ hourlySeries: hourly(800) }));
    expect(after.inverterChoice?.rule).toBe("loss");
    expect(after.dcAcRatio).toBeLessThanOrEqual(1.3 + 1e-9);
    expect(after.clipping.modelled || !after.clipping.applicable).toBe(true);
    expect(after.clipping.lossShare).toBeLessThanOrEqual(0.01 + 1e-9);
    expect(after.inverterKw).toBeLessThanOrEqual(before.inverterKw);
    expect(after.panelCount).toBe(before.panelCount);
  });
});
