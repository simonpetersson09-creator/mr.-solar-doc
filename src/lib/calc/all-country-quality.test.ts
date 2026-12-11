import { describe, expect, it } from "vitest";
import { COUNTRY_CONNECTION_CONFIGS, getConnectionConfig } from "@/config/connections";
import { connectionCapacityToMaxAcPowerKw, type ConnectionCapacity } from "@/config/connection-capacity";
import { COUNTRIES_WITH_PRICE_DEFAULTS } from "@/config/electricity-price-defaults";
import { getCountryConfig, resolveEconomicsDefaults } from "@/config/countries";
import { getPvConnectionRules, resolvePvPowerLimit } from "@/config/pv-connection-rules";
import { runCalculation } from "./engine";
import type { CalculationInput } from "./types";

// Synthetic resources isolate arithmetic from PVGIS/network availability.
const northernYield = [20, 40, 75, 110, 135, 140, 135, 110, 75, 40, 15, 5];
const codes = Object.keys(COUNTRY_CONNECTION_CONFIGS).sort();

function manualCapacity(code: string): ConnectionCapacity {
  const config = getConnectionConfig(code);
  if (config.capacityInputType === "contracted-kw") return { type: "contracted-kw", kw: 10 };
  if (config.capacityInputType === "contracted-kva") return { type: "contracted-kva", kva: 10 };
  return {
    type: "amperage", amperageA: 40,
    serviceType: config.defaultServiceType, voltageV: config.defaultVoltage,
    frequencyHz: config.defaultFrequencyHz,
  };
}

describe("all-country calculation quality (not regulatory certification)", () => {
  it("every country advertised with network settings has its own electricity assumptions", () => {
    expect(codes).toHaveLength(43);
    expect(codes).toEqual([...COUNTRIES_WITH_PRICE_DEFAULTS].sort());
  });

  it.each(codes)("%s: all presets or explicit manual input preserve capacity, energy and money", (code) => {
    const config = getConnectionConfig(code);
    const options = config.connectionOptions.length ? config.connectionOptions : [{ capacity: manualCapacity(code), impliedServiceType: undefined }];
    const economics = resolveEconomicsDefaults(code);
    expect(economics.currencyCode).not.toBe("XXX");
    expect(economics.valuesMissing).toBe(false);
    for (const option of options) {
      const capacity = option.capacity;
      const serviceType = option.impliedServiceType ?? capacity.serviceType ?? config.defaultServiceType;
      const voltageV = capacity.voltageV ?? (serviceType === "three-phase" ? 400 : config.defaultVoltage);
      const maxAcPowerKw = connectionCapacityToMaxAcPowerKw(capacity, config.contractedKvaPowerFactor === undefined ? {} : { contractedKvaPowerFactor: config.contractedKvaPowerFactor });
      // Independent unit physics; this does NOT validate the country's input interpretation.
      const expectedKw = capacity.type === "contracted-kw" ? capacity.kw : capacity.type === "contracted-kva" ? capacity.kva * (config.contractedKvaPowerFactor ?? 1) : capacity.amperageA * capacity.voltageV * (capacity.serviceType === "three-phase" ? Math.sqrt(3) : 1) / 1000;
      expect(maxAcPowerKw).toBeCloseTo(expectedKw, 8);
      const pv = resolvePvPowerLimit({ connectionCapacityKw: maxAcPowerKw, rules: getPvConnectionRules(code), serviceType, voltageV, serviceAmperageA: capacity.type === "amperage" ? capacity.amperageA : null });
      expect(pv.maxPvAcKw).toBeLessThanOrEqual(maxAcPowerKw + 1e-9);
      const monthly = code === "NZ" ? northernYield.map((_, i) => northernYield[(i + 6) % 12]!) : northernYield;
      const input: CalculationInput = {
        location: { address: "Quality fixture", latitude: code === "NZ" ? -41 : 50, longitude: 10, countryCode: code, region: "" },
        resource: { annualKwhPerKwp: monthly.reduce((a, b) => a + b, 0), monthlyKwhPerKwp: monthly, orientation: "unknown", tiltDegrees: 30, orientationAssumed: true, tiltAssumed: false, dataSource: "Synthetic quality fixture", calculationDate: "2026-12-11" },
        consumption: { annualKwh: 15000, monthlyKwh: Array(12).fill(1250), inputType: "monthly-manual", isEstimated: false },
        electrical: { maxAcPowerKw, connection: capacity, serviceType, gridVoltageV: voltageV, gridFrequencyHz: capacity.frequencyHz ?? config.defaultFrequencyHz, pvPowerLimitKw: pv.maxPvAcKw, pvLimitBinding: pv.binding, pvRulesStatus: pv.rulesStatus, gridProfileStatus: config.status, gridProfileConfirmed: true },
        economics: { selfConsumedValuePerKwh: economics.selfConsumedValuePerKwh, exportValuePerKwh: economics.exportValuePerKwh, gridCompensationPerKwh: economics.gridCompensationPerKwh, gridCompensationEnabled: getCountryConfig(code).economics.gridCompensation.enabled, currency: economics.currencyCode },
        selfConsumptionShare: 0.4, acceptedPaybackYears: 8, annualPriceChangeRate: 0,
      };
      const outcome = runCalculation(input);
      if (outcome.status === "grid-too-small") {
        expect(outcome.maxAcPowerKw).toBeLessThan(outcome.minimumSupportedInverterKw);
        continue;
      }
      expect(outcome.status, `${code} ${JSON.stringify(capacity)}`).toBe("success");
      if (outcome.status !== "success") throw new Error(`Failed ${code}`);
      const r = outcome.result;
      expect(r.inverterKw).toBeLessThanOrEqual(pv.maxPvAcKw + 1e-9);
      expect(r.gridConnectionLimitKw).toBeCloseTo(maxAcPowerKw, 6);
      expect(r.selfConsumption.kwh + r.exported.kwh).toBeCloseTo(r.annualProductionKwh, 3);
      expect(r.selfConsumedKwh).toBeLessThanOrEqual(15000);
      expect(r.economics.currency).toBe(economics.currencyCode);
      expect(r.economics.totalValue).toBeCloseTo(r.economics.selfConsumptionValue + r.economics.exportValue, 2);
      expect(r.economics.selfConsumptionValue).toBeCloseTo(r.selfConsumedKwh * economics.selfConsumedValuePerKwh!, 0);
      expect(r.economics.exportValue).toBeCloseTo(r.exportedKwh * economics.exportValuePerKwh!, 0);
      for (const value of [r.installedKwp, r.inverterKw, r.annualProductionKwh, r.economics.totalValue]) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
