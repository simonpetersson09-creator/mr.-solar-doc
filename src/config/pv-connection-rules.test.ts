import { describe, expect, it } from "vitest";
import {
  getPvConnectionRules,
  resolvePvPowerLimit,
} from "@/config/pv-connection-rules";
import { calculateSolarSystem } from "@/lib/calc/engine";
import type { CalculationInput } from "@/lib/calc/types";

describe("getPvConnectionRules", () => {
  it("returns verified rules for verified markets", () => {
    expect(getPvConnectionRules("SE")).toMatchObject({ status: "verified", maxPvAcKw: null });
    expect(getPvConnectionRules("DE")).toMatchObject({ status: "verified", maxPvAcKw: null });
  });

  it("never invents a ceiling for unknown countries", () => {
    const rules = getPvConnectionRules("ZZ");
    expect(rules.status).toBe("generic");
    expect(rules.maxPvAcKw).toBeNull();
  });
});

describe("resolvePvPowerLimit", () => {
  it("reports Sweden's classification without enforcing it as an AC ceiling", () => {
    const se = resolvePvPowerLimit({
      connectionCapacityKw: 110,
      rules: getPvConnectionRules("SE"),
    });
    expect(se.maxPvAcKw).toBe(110);
    expect(se.binding).toBe("connection-capacity");
    expect(se.simplifiedProcessLimitKw).toBe(43.5);
    expect(se.connectionCapacityKw).toBe(110);
  });

  it("lets a small connection bind even in a high-limit market", () => {
    const se = resolvePvPowerLimit({
      connectionCapacityKw: 11,
      rules: getPvConnectionRules("SE"),
    });
    expect(se.maxPvAcKw).toBe(11);
    expect(se.binding).toBe("connection-capacity");
  });

  it("does not cap generic markets", () => {
    const zz = resolvePvPowerLimit({
      connectionCapacityKw: 63,
      rules: getPvConnectionRules("ZZ"),
    });
    expect(zz.maxPvAcKw).toBe(63);
    expect(zz.rulesStatus).toBe("generic");
  });

  it.each([
    ["SE", 43.5], ["DE", 30], ["AT", 20], ["DK", null],
  ] as const)("%s: process thresholds never replace physical connection capacity", (country, threshold) => {
    const rules = getPvConnectionRules(country);
    expect(rules.maxPvAcKw).toBeNull();
    for (const connectionCapacityKw of [7, 60]) {
      const limit = resolvePvPowerLimit({ connectionCapacityKw, rules, serviceType: "three-phase" });
      expect(limit.maxPvAcKw).toBe(connectionCapacityKw);
      expect(limit.binding).toBe("connection-capacity");
      expect(limit.simplifiedProcessLimitKw).toBe(threshold);
    }
    if (country === "DK") expect(rules.noteKeys).not.toContain("pvRules.dk.simplified");
  });

  it.each(["DE", "AT"])("%s: still enforces the existing single-phase limit", (country) => {
    const limit = resolvePvPowerLimit({ connectionCapacityKw: 10, rules: getPvConnectionRules(country), serviceType: "single-phase" });
    expect(limit.maxPvAcKw).toBe(4.6);
    expect(limit.binding).toBe("service-pv-rule");
  });
});

function input(overrides: Partial<CalculationInput["electrical"]>): CalculationInput {
  return {
    location: { latitude: 59.3, longitude: 18.1, countryCode: "SE" },
    resource: {
      annualKwhPerKwp: 950,
      monthlyKwhPerKwp: [20, 40, 80, 110, 130, 135, 130, 110, 75, 45, 20, 15],
    },
    consumption: { annualKwh: 60000, monthlyKwh: Array.from({ length: 12 }, () => 5000) },
    electrical: { maxAcPowerKw: 138, ...overrides },
    economics: { currency: "SEK", selfConsumedValuePerKwh: 1.5, exportValuePerKwh: 0.5 },
    selfConsumptionShare: 0.4,
    acceptedPaybackYears: 12,
    annualPriceChangeRate: 0.02,
    inverterSizesKw: [3, 5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60],
  } as CalculationResultInput;
}
type CalculationResultInput = CalculationInput;

describe("engine respects the PV rule ceiling", () => {
  it.each([
    ["SE", 43.5], ["DE", 30], ["AT", 20], ["DK", 11],
  ] as const)("%s: can recommend above the removed country cap", (country, oldCap) => {
    const limit = resolvePvPowerLimit({ connectionCapacityKw: 60, rules: getPvConnectionRules(country), serviceType: "three-phase" });
    const fixture = input({ maxAcPowerKw: 60, serviceType: "three-phase", pvPowerLimitKw: limit.maxPvAcKw, pvLimitBinding: limit.binding, simplifiedProcessLimitKw: limit.simplifiedProcessLimitKw });
    fixture.location.countryCode = country;
    fixture.consumption = { annualKwh: 300000, monthlyKwh: Array(12).fill(25000) };
    const result = calculateSolarSystem(fixture);
    expect(result.inverterKw).toBeGreaterThan(oldCap);
    expect(result.inverterKw).toBeLessThanOrEqual(60);
    expect(result.pvLimitBinding).toBe("connection-capacity");
    expect(result.aboveSimplifiedProcessLimit).toBe(country !== "DK");
  });

  it("caps the inverter at the permitted PV power, not the connection", () => {
    const result = calculateSolarSystem(
      input({ pvPowerLimitKw: 43.5, pvLimitBinding: "pv-rule", pvRulesStatus: "verified" }),
    );
    expect(result.inverterKw).toBeLessThanOrEqual(43.5);
    expect(result.gridConnectionLimitKw).toBe(138);
    expect(result.pvPowerLimitKw).toBe(43.5);
    expect(result.pvLimitBinding).toBe("pv-rule");
    expect(result.notes).toContain("pv-limit-pv-rule");
  });

  it("falls back to the connection capacity without a PV rule", () => {
    const result = calculateSolarSystem(input({ maxAcPowerKw: 17.3 }));
    expect(result.pvPowerLimitKw).toBe(17.3);
    expect(result.pvLimitBinding).toBe("connection-capacity");
    expect(result.inverterKw).toBeLessThanOrEqual(17.3);
  });
});
