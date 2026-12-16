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

  it("uses the loss rule: inverter within 35 % and <= 1 % modelled clipping, never fewer panels", () => {
    const before = calculateSolarSystem(input());
    const after = calculateSolarSystem(input({ hourlySeries: hourly(800) }));
    expect(after.inverterChoice?.rule).toBe("loss");
    expect(after.dcAcRatio).toBeLessThanOrEqual(1.35 + 1e-9);
    expect(after.clipping.modelled || !after.clipping.applicable).toBe(true);
    expect(after.clipping.lossShare).toBeLessThanOrEqual(0.01 + 1e-9);
    expect(after.panelCount).toBeGreaterThanOrEqual(before.panelCount);
  });

  it("uses the room on a limiting main fuse up to 35 % and 1 % clipping", () => {
    const big = { annualKwh: 25_000, monthlyKwh: null };
    const before = calculateSolarSystem(input({ consumption: big }));
    const after = calculateSolarSystem(input({ consumption: big, hourlySeries: hourly(700) }));
    const fuseKw = 25 * MARKETS["SE"]!.kwPerAmp;
    expect(after.installedKwp).toBeGreaterThanOrEqual(before.installedKwp);
    expect(after.inverterKw).toBeLessThanOrEqual(fuseKw + 1e-9);
    expect(after.dcAcRatio).toBeLessThanOrEqual(1.35 + 1e-9);
    expect(after.dcAcRatio).toBeGreaterThan(1.25);
    expect(after.clipping.lossShare).toBeLessThanOrEqual(0.01 + 1e-9);
  });

  it("sizes a small household to its consumption instead of the DC/AC window", () => {
    const small = { annualKwh: 5_000, monthlyKwh: null };
    const after = calculateSolarSystem(input({ consumption: small, hourlySeries: hourly(700) }));
    const parityKwp = 5_000 / MONTHLY.reduce((a, b) => a + b, 0);
    // Within one panel of parity (the profile selection may round up).
    expect(Math.abs(after.installedKwp - parityKwp)).toBeLessThanOrEqual(0.43 + 1e-9);
    expect(after.dcAcRatio).toBeLessThanOrEqual(1.35 + 1e-9);
    expect(after.clipping.lossShare).toBeLessThanOrEqual(0.01 + 1e-9);
  });

  it("never recommends more panels than consumption motivates", () => {
    const after = calculateSolarSystem(input({ hourlySeries: hourly(700) }));
    const before = calculateSolarSystem(input());
    const parityKwp = 9_500 / MONTHLY.reduce((a, b) => a + b, 0);
    expect(after.installedKwp).toBeLessThanOrEqual(
      Math.max(before.installedKwp, parityKwp + 0.43 / 2) + 1e-9,
    );
  });

  it("aims the reserve rule at the same size as the hourly rule, without a clipping claim", () => {
    for (const annualKwh of [5_000, 9_500, 25_000]) {
      const consumption = { annualKwh, monthlyKwh: null };
      const reserve = calculateSolarSystem(input({ consumption }));
      const main = calculateSolarSystem(input({ consumption, hourlySeries: hourly(700) }));
      expect(reserve.installedKwp).toBeCloseTo(main.installedKwp, 6);
      expect(reserve.dcAcRatio).toBeLessThanOrEqual(1.35 + 1e-9);
      expect(reserve.inverterChoice?.rule).toBe("profile");
      expect(reserve.clipping.modelled).toBe(false);
    }
  });
});
