import { describe, expect, it } from "vitest";

import i18n from "@/i18n";
import { SUPPORTED_LANGUAGES } from "@/i18n/languages";
import { sensitivityTranslations } from "@/i18n/sensitivity";
import { calculateSolarSystem } from "@/lib/calc/engine";
import type { CalculationInput, CalculationResult } from "@/lib/calc/types";
import { MARKETS } from "@/config/markets";
import { generateReportBlob, type ReportLabels } from "./solar-report-service";

const MONTHLY_KWH_PER_KWP = [22, 45, 90, 121, 140, 137, 133, 111, 74, 41, 19, 5];

function makeResult(): CalculationResult {
  const market = MARKETS["SE"]!;
  const input: CalculationInput = {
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
  };
  return calculateSolarSystem(input);
}

function labelsFor(language: string): ReportLabels {
  const t = i18n.getFixedT(language);
  const known: Record<string, unknown> = {
    origin: t("report.origin", { returnObjects: true }),
    fields: t("report.fields", { returnObjects: true }),
    installerChecklistItems: t("report.installerChecklistItems", { returnObjects: true }),
    faqItems: t("report.faqItems", { returnObjects: true }),
    panelAssumptionLines: [],
    panelAssumptionTitle: null,
    limitReason: null,
    simplifiedProcessNote: null,
    consumptionShape: null,
    loadProfile: undefined,
    selfConsumptionMode: undefined,
    selfConsumptionCappedNote: null,
    shadingNote: null,
    clippingNote: null,
    sensitivity: t("sensitivity", { returnObjects: true }),
    extras: t("reportExtras", { returnObjects: true }),
  };
  // Remaining labels are plain strings; their wording is irrelevant here.
  return new Proxy(known, {
    get: (target, key) => (key in target ? target[key as string] : String(key)),
  }) as unknown as ReportLabels;
}

async function pageCount(blob: Blob): Promise<number> {
  const text = new TextDecoder("latin1").decode(await blob.arrayBuffer());
  return (text.match(/\/Type\s*\/Page\b/g) ?? []).length;
}

describe("sensitivity page in the paid PDF", () => {
  it("has complete copy in every supported language", () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const copy = sensitivityTranslations[language];
      for (const value of Object.values(copy)) expect(value.trim().length).toBeGreaterThan(0);
      expect(copy.colMaxInvestment).toContain("{{years}}");
      expect(copy.points).toContain("{{value}}");
      expect(copy.perYear).toContain("{{value}}");
    }
  });

  it("adds exactly one page in every language, and none for earlier reports", async () => {
    const result = makeResult();
    expect(result.sensitivity?.selfConsumption).toHaveLength(5);
    const { sensitivity: _omitted, ...earlier } = result;
    for (const language of SUPPORTED_LANGUAGES) {
      const labels = labelsFor(language);
      const withPage = await pageCount(generateReportBlob({ result, labels, locale: language }));
      const without = await pageCount(
        generateReportBlob({ result: earlier, labels, locale: language }),
      );
      expect(withPage - without, language).toBe(1);
    }
  }, 120_000);
});
