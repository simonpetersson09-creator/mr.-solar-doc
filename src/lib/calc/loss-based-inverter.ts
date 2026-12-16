/**
 * Loss-based inverter selection (used only when real hourly data exists).
 *
 * The array size follows the household's motivated target (consumption parity
 * capped by the connection, never below the profile selection); the inverter is
 * then the smallest configuration that keeps BOTH
 *   - DC/AC at or below ABSOLUTE_MAX_DC_AC_RATIO, and
 *   - modelled annual clipping at or below MAX_ANNUAL_CLIPPING_SHARE.
 * Fewer units win over a smaller total when no prices are known. When the
 * connection allows no passing inverter for the target array, panels are
 * removed one at a time until a pair passes (panels and inverter are chosen
 * together). Without hourly data the caller keeps the profile-based selector.
 */

import { ABSOLUTE_MAX_DC_AC_RATIO } from "@/config/constants";
import type { InverterOption } from "@/config/inverter-catalog";
import { computeClippingLoss, type ClippingLossModel, type HourlyPowerSample } from "./clipping";

/** Highest accepted modelled clipping share of annual production. */
export const MAX_ANNUAL_CLIPPING_SHARE = 0.01;

const EPS = 1e-9;

export interface HourlySeries {
  hourly: HourlyPowerSample[];
  dataSource: string;
  year: number;
}

/** Why the next smaller inverter was not chosen. */
export type SmallerInverterBlock = "ratio" | "loss";

export interface SmallerInverterAlternative {
  totalAcKw: number;
  dcAcRatio: number;
  /** Modelled annual clipping share; null when the ratio cap already blocks it. */
  lossShare: number | null;
  blockedBy: SmallerInverterBlock;
}

export interface LossBasedSelection {
  panelCount: number;
  option: InverterOption;
  clipping: ClippingLossModel;
  /** Next smaller buildable total AC power, or null when none exists. */
  smallerAlternative: SmallerInverterAlternative | null;
}

export function selectLossBasedSystem(params: {
  targetPanelCount: number;
  minPanelCount: number;
  panelPowerKwp: number;
  /** Already limited to the connection's AC ceiling. */
  inverters: InverterOption[];
  series: HourlySeries;
  maxLossShare?: number;
}): LossBasedSelection | null {
  const maxLoss = params.maxLossShare ?? MAX_ANNUAL_CLIPPING_SHARE;
  const panel = params.panelPowerKwp;
  const options = [...params.inverters]
    .filter((o) => o.totalAcKw > 0)
    .sort((a, b) => a.totalAcKw - b.totalAcKw || a.unitCount - b.unitCount);
  if (options.length === 0 || panel <= 0) return null;

  const lossCache = new Map<string, ClippingLossModel>();
  const lossFor = (ratio: number): ClippingLossModel => {
    const key = ratio.toFixed(6);
    let model = lossCache.get(key);
    if (!model) {
      model = computeClippingLoss({
        hourly: params.series.hourly,
        dcAcRatio: ratio,
        dataSource: params.series.dataSource,
        year: params.series.year,
      });
      lossCache.set(key, model);
    }
    return model;
  };

  for (let count = params.targetPanelCount; count >= params.minPanelCount; count -= 1) {
    const kwp = count * panel;
    const passing: Array<{ option: InverterOption; model: ClippingLossModel }> = [];
    for (const option of options) {
      const ratio = kwp / option.totalAcKw;
      if (ratio > ABSOLUTE_MAX_DC_AC_RATIO + EPS) continue;
      const model = lossFor(ratio);
      if (model.annualLossShare <= maxLoss + EPS) passing.push({ option, model });
    }
    if (passing.length === 0) continue;
    passing.sort(
      (a, b) =>
        a.option.unitCount - b.option.unitCount || a.option.totalAcKw - b.option.totalAcKw,
    );
    const chosen = passing[0]!;

    const smaller = options
      .filter((o) => o.totalAcKw < chosen.option.totalAcKw - EPS)
      .at(-1);
    let smallerAlternative: SmallerInverterAlternative | null = null;
    if (smaller) {
      const ratio = kwp / smaller.totalAcKw;
      const overCap = ratio > ABSOLUTE_MAX_DC_AC_RATIO + EPS;
      const loss = overCap ? null : lossFor(ratio).annualLossShare;
      // A smaller total that passes was only skipped for having more units.
      if (overCap || (loss ?? 0) > maxLoss + EPS) {
        smallerAlternative = {
          totalAcKw: smaller.totalAcKw,
          dcAcRatio: ratio,
          lossShare: loss,
          blockedBy: overCap ? "ratio" : "loss",
        };
      }
    }
    return { panelCount: count, option: chosen.option, clipping: chosen.model, smallerAlternative };
  }
  return null;
}
