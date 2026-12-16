import { describe, expect, it } from "vitest";
import { selectLossBasedSystem, type HourlySeries } from "./loss-based-inverter";
import type { InverterOption } from "@/config/inverter-catalog";
import { buildInverterOptions, inverterCatalogFor } from "@/config/inverter-catalog";

/** One year, every day: 8 h at `peak` W per kWp and 8 h at half of it. */
function series(peakW: number): HourlySeries {
  const hourly = [];
  for (let m = 1; m <= 12; m += 1) {
    for (let d = 1; d <= 30; d += 1) {
      for (let h = 0; h < 24; h += 1) {
        const powerW = h >= 8 && h < 16 ? (h === 12 ? peakW : peakW / 2) : 0;
        hourly.push({ time: `2020${String(m).padStart(2, "0")}${String(d).padStart(2, "0")}:${String(h).padStart(2, "0")}10`, powerW });
      }
    }
  }
  return { hourly, dataSource: "test", year: 2020 };
}
const single = (kw: number): InverterOption => ({ unitKw: kw, unitCount: 1, totalAcKw: kw });
const panel = 0.43;

describe("loss-based inverter rule", () => {
  it("supports a near-675 kWp array on 500 kW AC with at most 1 % clipping", () => {
    const r = selectLossBasedSystem({
      targetPanelCount: Math.floor(675 / panel), minPanelCount: 1,
      panelPowerKwp: panel,
      inverters: buildInverterOptions(inverterCatalogFor({ serviceType: "three-phase" }), 554.256258),
      series: series(700),
    })!;
    expect(r.option.totalAcKw).toBe(500);
    expect(r.option.unitCount).toBe(1);
    expect(r.panelCount).toBe(Math.floor(675 / panel));
    expect(r.panelCount * panel).toBeLessThanOrEqual(675);
    expect((r.panelCount * panel) / r.option.totalAcKw).toBeLessThanOrEqual(1.35);
    expect(r.clipping.annualLossShare).toBeLessThanOrEqual(0.01);
  });

  it("picks the smallest inverter within 35 % when clipping is negligible", () => {
    const r = selectLossBasedSystem({ targetPanelCount: 25, minPanelCount: 1, panelPowerKwp: panel, inverters: [7, 8, 9, 10, 12].map(single), series: series(700) })!;
    expect(r.option.totalAcKw).toBe(8);
    expect(r.panelCount).toBe(25);
    expect(r.smallerAlternative?.blockedBy).toBe("ratio");
  });

  it("steps up when the smaller inverter would clip more than 1 %", () => {
    const r = selectLossBasedSystem({ targetPanelCount: 25, minPanelCount: 1, panelPowerKwp: panel, inverters: [8, 9, 10, 12].map(single), series: series(1000) })!;
    expect(r.clipping.annualLossShare).toBeLessThanOrEqual(0.01);
    expect(r.option.totalAcKw).toBeGreaterThan(9);
    expect(r.smallerAlternative?.blockedBy).toBe("loss");
  });

  it("prefers one unit over several when no prices are known", () => {
    const r = selectLossBasedSystem({ targetPanelCount: 25, minPanelCount: 1, panelPowerKwp: panel, inverters: [{ unitKw: 5, unitCount: 2, totalAcKw: 10 }, single(12)], series: series(800) })!;
    expect(r.option.unitCount).toBe(1);
    expect(r.option.totalAcKw).toBe(12);
  });

  it("removes panels when the connection allows no passing inverter", () => {
    const r = selectLossBasedSystem({ targetPanelCount: 25, minPanelCount: 1, panelPowerKwp: panel, inverters: [3, 5].map(single), series: series(800) })!;
    expect(r.option.totalAcKw).toBe(5);
    expect(r.panelCount * panel).toBeLessThanOrEqual(5 * 1.35 + 1e-9);
    expect(r.panelCount).toBe(15);
  });
});
