import { jsPDF } from "jspdf";
import { inverterChoiceText } from "@/i18n/inverter-choice";
import type { SensitivityCopy } from "@/i18n/sensitivity";
import { chartConsumptionIsEstimated, chartMonthlyConsumption } from "@/lib/chart-consumption";
import type { ReportExtrasCopy } from "@/i18n/report-extras";
import type { SensitivityRow } from "@/lib/calc/sensitivity";
import type { CalculationResult, ValueOrigin } from "@/lib/calc/types";
import {
  formatCurrency,
  formatCurrencyPrecise,
  formatDecimal,
  formatNumber,
  isoDateOnly,
} from "@/lib/format";
import { formatInverterPower } from "@/lib/inverter-display";
import {
  formatConnectionCapacity,
  gridAcDisplayFactor,
  gridMethodNoteKind,
} from "@/lib/connection-display";

import { BRAND_RGB } from "@/config/brand";
import { defaultCompassAzimuthForLatitude } from "@/lib/geo/hemisphere";

import { shareFile, type ShareOutcome } from "./native-service";
import {
  NOTO_SANS_BOLD_BASE64,
  NOTO_SANS_REGULAR_BASE64,
} from "@/assets/fonts/noto-sans-unicode";

/**
 * Calculation Engine -> Calculation Result -> Report Service -> PDF.
 * This module presents finished results only; it contains no sizing logic.
 */

export type ReportFieldLabels = Record<string, string> & {
  array: string;
  inverter: string;
  installedDc: string;
  panelsUnit: string;
  dcAcRatio: string;
  oversizing: string;
  mainFuse: string;
  maxAc: string;
  annualProduction: string;
  specificYield: string;
  dataSource: string;
  address: string;
  coordinates: string;
  annualConsumption: string;
  selfConsumption: string;
  exported: string;
  assumedPrice: string;
  currency: string;
  economicValue: string;
  orientation: string;
  exactOrientation: string;
  coverage: string;
  savings: string;
  tilt: string;
  calculationVersion: string;
};

export interface ReportLabels {
  title: string;
  appName: string;
  summary: string;
  /** Section heading for the technical key figures cards. */
  technical: string;
  /** Section heading for the economic key figures cards. */
  economicSummary: string;
  sizing: string;
  production: string;
  consumption: string;
  economics: string;
  assumptions: string;
  disclaimer: string;
  generated: string;
  months: string[];
  /** Consumer-facing sentence explaining why the array ended up at this size. */
  rationale: string;
  coverageNote: string;
  /** Explains that the investment-level figure uses simple payback and is not a quote. */
  paybackNote: string;
  /** Explains that the quote comparison uses the same calculation assumptions. */
  quoteNote: string;
  /**
   * The household load profile behind the modelled self-consumption. A standard
   * assumption, not measured consumption. Optional for older callers.
   */
  loadProfile?: { label: string; value: string; note: string };
  /** Whether the self-consumption share is automatically estimated or entered manually. */
  selfConsumptionMode?: { label: string; value: string; note: string | null };
  /** Shown when physical limits capped the requested share. */
  selfConsumptionCappedNote?: string | null;
  /** States that local shading from trees or buildings is not included. */
  shadingNote?: string | null;
  /** Inverter clipping: either the modelled loss or that it is not modelled. */
  clippingNote?: string | null;
  chartProduction: string;
  chartConsumption: string;
  /** Where the consumption data came from (imported / entered / estimated). */
  consumptionSource: string;
  /** Chosen estimated profile, when the monthly data is estimated. */
  consumptionShape?: string | null;
origin: Record<ValueOrigin, string>;
  fields: ReportFieldLabels;
  /** Shown instead of money when the market has no verified price data. */
  economicsRequiresPrice: string;
  /** Short inline placeholder for a money value that cannot be calculated. */
  economicsRequiresPriceShort: string;
  /** Warning shown when the grid profile is generic/unverified. */
  gridUnverifiedWarning: string;
  /** Heading for the unverified grid warning. */
  gridUnverifiedTitle: string;
  /** LCOE block: heading, cost/value labels and the basis sentence. */
  productionCostTitle?: string;
  productionCostLabel?: string;
  productionCostValueLabel?: string;
  productionCostBasis?: string;
  /** Allowed PV power and which rule binds it. */
  pvLimitLabel?: string;
  bindingLimitLabel?: string;
  bindingLimitValue?: string;
  /** Explanation shown when a PV rule, not the fuse, sets the size. */
  limitReason?: string | null;
  /** Note shown when the system exceeds the simplified process ceiling. */
  simplifiedProcessNote?: string | null;
  /** US/CA: heading and sentences for the electrical-panel assumption. */
  panelAssumptionTitle?: string | null;
  panelAssumptionLines?: string[];
  /** Marks the chart's consumption bars when they are an estimate. */
  estimatedBadge?: string;
  /** Copy for the sensitivity analysis page (paid report only). */
  sensitivity?: SensitivityCopy;
  /** Front-page conclusion and checklist group headings. */
  extras?: ReportExtrasCopy;
  /** Label for the number of solar panels. */
  solarPanelCountLabel?: string;
  /** Explains the compass value, e.g. "Azimuth (180° = south)". */
  azimuthHint?: string;
  /** Heading for the installer checklist page. */
  installerChecklistTitle: string;
  /** Checklist lines; may contain {{acPower}}, {{production}}, {{kwp}}, {{investment}}. */
  installerChecklistItems: string[];
  /** Heading for the FAQ page. */
  faqTitle: string;
  /** FAQ entries rendered on their own page at the end of the report. */
  faqItems: Array<{ q: string; a: string }>;
}

export interface ReportOptions {
  result: CalculationResult;
  labels: ReportLabels;
  locale: string;
}

const PAGE = { width: 210, height: 297, margin: 18 };
/**
 * The report uses the same brand palette as the app (see `@/config/brand`):
 * brand black as the primary ink/surface, brand yellow as the accent for
 * summary cards and key figures, on a near-white paper background so the PDF
 * stays print-friendly.
 */
const INK: [number, number, number] = BRAND_RGB.black;
const MUTED: [number, number, number] = BRAND_RGB.muted;
const PRIMARY: [number, number, number] = BRAND_RGB.black;
const ACCENT: [number, number, number] = BRAND_RGB.yellow;
/** Very light neutral used for card fills — never a full-page yellow. */
const CREAM: [number, number, number] = BRAND_RGB.paper;
const LINE: [number, number, number] = BRAND_RGB.line;
/** Slightly deeper yellow, matching the app's primary CTA. */
const ACCENT_DEEP: [number, number, number] = BRAND_RGB.yellowCta;
/** Soft yellow tint for highlighted rows that must stay readable in print. */
const ACCENT_TINT: [number, number, number] = BRAND_RGB.yellowSoft;


interface Row {
  label: string;
  value: string;
  origin?: ValueOrigin;
}

/**
 * jsPDF's core fonts are WinAnsi-encoded: they lack U+2212, thin spaces and the
 * Central/Eastern European letters used by currency symbols ("zł") and by the
 * Polish/Czech/Slovak/Slovenian/Baltic translations. Normalise before drawing so
 * the right currency and text always render instead of stray glyphs.
 */
const WINANSI_FALLBACK: Record<string, string> = {
  ł: "l",
  Ł: "L",
  č: "c",
  Č: "C",
  ć: "c",
  Ć: "C",
  ě: "e",
  Ě: "E",
  ę: "e",
  Ę: "E",
  ą: "a",
  Ą: "A",
  ś: "s",
  Ś: "S",
  š: "s",
  Š: "S",
  ż: "z",
  Ż: "Z",
  ź: "z",
  Ź: "Z",
  ž: "z",
  Ž: "Z",
  ń: "n",
  Ń: "N",
  ň: "n",
  Ň: "N",
  ř: "r",
  Ř: "R",
  ť: "t",
  Ť: "T",
  ď: "d",
  Ď: "D",
  ů: "u",
  Ů: "U",
  ű: "u",
  Ű: "U",
  ő: "o",
  Ő: "O",
  ā: "a",
  Ā: "A",
  ē: "e",
  Ē: "E",
  ī: "i",
  Ī: "I",
  ū: "u",
  Ū: "U",
  ģ: "g",
  Ģ: "G",
  ķ: "k",
  Ķ: "K",
  ļ: "l",
  Ļ: "L",
  ņ: "n",
  Ņ: "N",
  ė: "e",
  Ė: "E",
  į: "i",
  Į: "I",
  ų: "u",
  Ų: "U",
  đ: "d",
  Đ: "D",
  ŕ: "r",
  Ŕ: "R",
  ĺ: "l",
  Ĺ: "L",
  ľ: "l",
  Ľ: "L",
};

/**
 * Text sanitation for the WinAnsi core fonts. With an embedded Unicode font
 * (Greek/Cyrillic reports) only the few symbols that are genuinely absent from
 * the subset are replaced — the letters themselves are kept intact.
 */
export function pdfText(value: string, unicode = false): string {
  const base = value
    .replace(/\u2212/g, "-")
    .replace(/[\u202f\u2009]/g, "\u00a0")
    // Bidi controls (from RTL locales' Intl output) are invisible on screen but
    // jsPDF has no bidi engine, so they leak in as stray glyphs.
    .replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, "")
    // Maths symbols outside WinAnsi render as stray quotes in Helvetica.
    .replace(/\u221a3/g, "1,73")
    .replace(/\u221a/g, "sqrt");
  if (unicode) return base;
  return base.replace(/[^\u0000-\u00ff]/g, (char) => WINANSI_FALLBACK[char] ?? char);
}


/** Scripts that need a bundled Unicode font instead of the WinAnsi core fonts. */
const GREEK_OR_CYRILLIC = /[\u0370-\u03ff\u1f00-\u1fff\u0400-\u052f]/;
/** Scripts whose correct rendering needs complex-text shaping jsPDF cannot do. */
const UNSHAPABLE_SCRIPT = /[\u0900-\u097f\u0600-\u06ff\u0590-\u05ff]/;

export function reportNeedsUnicodeFont(text: string): boolean {
  return GREEK_OR_CYRILLIC.test(text);
}

/**
 * Number/currency formatting locale for the report. When the report falls back
 * to English (Hebrew, Hindi, Arabic …) the formatting locale follows it, keeping
 * the customer's region. Right-to-left locales otherwise emit bidi controls that
 * jsPDF cannot lay out, which visually reverses amounts ("SEK" → "KES").
 * Presentation only: the numbers themselves are untouched.
 */
export function reportLocale(locale: string, language: string): string {
  if (reportLanguage(language) === language) return locale;
  const region = locale.split("-").slice(1).join("-");
  return region ? `en-${region}` : "en";
}

/**
 * Characters the bundled subset (Latin, Greek, Cyrillic) plus the core fonts can
 * actually draw. Everything else — Devanagari, Hebrew, Arabic, CJK — would come
 * out as stray glyphs.
 */
const UNRENDERABLE_LETTER =
  /[^\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]/u;

/** Same place, language-neutral: four decimals is roughly 11 m. */
function coordinateLabel(latitude: number, longitude: number): string {
  return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
}

/**
 * The address is customer data in whatever script the map search returned, so a
 * Hindi or Hebrew street name would be unreadable even in the English fallback
 * report. Address parts the PDF can render are kept verbatim; when any part
 * cannot be rendered the coordinates of the very same saved location are added
 * (or used alone), so the report never shows broken glyphs and never names a
 * different place. Works offline: no lookup, nothing fetched at export time.
 */
export function reportAddress(
  address: string,
  latitude: number,
  longitude: number,
): string {
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  const renderable = parts.filter((part) => !UNRENDERABLE_LETTER.test(part));
  const coordinates = coordinateLabel(latitude, longitude);
  if (renderable.length === parts.length && parts.length > 0) return parts.join(", ");
  if (renderable.length === 0) return coordinates;
  return `${renderable.join(", ")} (${coordinates})`;
}


/**
 * jsPDF draws glyph by glyph without shaping, so Devanagari (and other complex
 * scripts) would come out reordered and unjoined even with full glyph coverage.
 * Such a report is written in English instead of printing malformed text.
 */
export function reportLanguage(language: string): string {
  return UNSHAPABLE_SCRIPT.test(language) || /^(hi|he|ar|fa|ur|bn|ta|te|th|my|km)\b/.test(language)
    ? "en"
    : language;
}

const UNICODE_FONT = "NotoSans";

/** Embeds the bundled subset; nothing is fetched at export time. */
function registerUnicodeFont(doc: jsPDF) {
  doc.addFileToVFS("NotoSans-Regular.ttf", NOTO_SANS_REGULAR_BASE64);
  doc.addFont("NotoSans-Regular.ttf", UNICODE_FONT, "normal");
  doc.addFileToVFS("NotoSans-Bold.ttf", NOTO_SANS_BOLD_BASE64);
  doc.addFont("NotoSans-Bold.ttf", UNICODE_FONT, "bold");
}

class ReportDocument {
  readonly doc: jsPDF;
  private y = PAGE.margin;
  private readonly unicode: boolean;

  constructor(unicode = false) {
    this.doc = new jsPDF({ unit: "mm", format: "a4" });
    this.unicode = unicode;
    if (unicode) registerUnicodeFont(this.doc);
    // Central text sanitation: core PDF fonts lack a few Unicode glyphs.
    const drawText = this.doc.text.bind(this.doc);
    (this.doc as unknown as { text: unknown }).text = ((value: unknown, ...rest: unknown[]) =>
      (drawText as (...args: unknown[]) => unknown)(
        Array.isArray(value)
          ? value.map((line) => pdfText(String(line), unicode))
          : pdfText(String(value), unicode),
        ...rest,
      )) as unknown as jsPDF["text"];
    this.useFont("normal");
  }

  /**
   * One font switch for the whole report. The embedded subset ships regular and
   * bold only, so italic falls back to regular there — same size and colour, so
   * the layout is identical.
   */
  private useFont(style: "normal" | "bold" | "italic") {
    if (this.unicode) {
      this.doc.setFont(UNICODE_FONT, style === "bold" ? "bold" : "normal");
      return;
    }
    this.doc.setFont("helvetica", style);
  }


  private ensureSpace(height: number) {
    if (this.y + height > PAGE.height - PAGE.margin) {
      this.doc.addPage();
      this.y = PAGE.margin;
    }
  }

  header(title: string, appName: string, subtitle: string, generated: string) {
    this.doc.setFillColor(...ACCENT);
    this.doc.rect(0, 0, PAGE.width, 30, "F");
    this.doc.setFillColor(...ACCENT_DEEP);
    this.doc.rect(0, 30, PAGE.width, 1.6, "F");
    this.doc.setTextColor(...INK);
    this.useFont("bold");
    this.doc.setFontSize(18);
    this.doc.text(title, PAGE.margin, 15);
    this.useFont("normal");
    this.doc.setFontSize(9);
    this.doc.text(appName, PAGE.margin, 22);
    this.doc.text(generated, PAGE.width - PAGE.margin, 22, { align: "right" });

    // Address block sits below the band so it can never overlap the header text.
    this.y = 40;
    this.useFont("bold");
    this.doc.setFontSize(11);
    this.doc.setTextColor(...INK);
    const lines = this.doc.splitTextToSize(subtitle, PAGE.width - PAGE.margin * 2) as string[];
    this.doc.text(lines, PAGE.margin, this.y);
    this.y += lines.length * 5 + 10;
  }

  pageBreak() {
    this.doc.addPage();
    this.y = PAGE.margin;
  }

  /**
   * Soft break: keeps the flow going when the next block still fits,
   * otherwise starts a new page. Avoids half-empty pages.
   */
  softBreak(neededHeight = 60) {
    if (this.y <= PAGE.margin) return;
    if (this.y + neededHeight > PAGE.height - PAGE.margin) {
      this.pageBreak();
    } else {
      this.y += 8;
    }
  }


  /** Smaller group label inside a section (e.g. the assumption groups). */
  subheading(text: string) {
    if (!text.trim()) return;
    this.ensureSpace(12);
    this.y += 2;
    this.useFont("bold");
    this.doc.setFontSize(9.5);
    this.doc.setTextColor(...PRIMARY);
    this.doc.text(text, PAGE.margin, this.y);
    this.y += 5;
  }

  sectionTitle(text: string) {

    this.ensureSpace(18);
    this.y += 2;
    this.useFont("bold");
    this.doc.setFontSize(12);
    this.doc.setTextColor(...PRIMARY);
    this.doc.text(text, PAGE.margin, this.y);
    this.y += 2.5;
    this.doc.setDrawColor(...ACCENT);
    this.doc.setLineWidth(0.8);
    this.doc.line(PAGE.margin, this.y, PAGE.margin + 22, this.y);
    this.y += 6;
  }

  /** One-sentence conclusion in plain words, directly under a section title. */
  lead(text: string) {
    if (!text.trim()) return;
    this.useFont("bold");
    this.doc.setFontSize(11);
    this.doc.setTextColor(...INK);
    const lines = this.doc.splitTextToSize(text, PAGE.width - PAGE.margin * 2) as string[];
    this.ensureSpace(lines.length * 5.4 + 6);
    this.doc.text(lines, PAGE.margin, this.y + 1);
    this.y += lines.length * 5.4 + 5;
  }

  /**
   * Key-figure cards. "accent" (brand yellow) is reserved for the headline
   * figures; "light" cards stay neutral and only an `accent` item is yellow.
   */
  highlights(
    items: Array<{ label: string; value: string; accent?: boolean }>,
    tone: "accent" | "light" = "accent",
  ) {
    const width = (PAGE.width - PAGE.margin * 2 - 8) / items.length;
    this.ensureSpace(30);
    items.forEach((item, index) => {
      // Key figures sit on brand yellow with black text — the same treatment
      // as the highlight cards in the app.
      const x = PAGE.margin + index * (width + 4);
      const yellow = tone === "accent" || item.accent === true;
      this.doc.setFillColor(...(yellow ? ACCENT : CREAM));
      this.doc.setDrawColor(...(yellow ? ACCENT_DEEP : LINE));
      this.doc.setLineWidth(0.2);
      this.doc.roundedRect(x, this.y, width, 24, 2.5, 2.5, "FD");
      this.doc.setFontSize(8);
      this.doc.setTextColor(...INK);
      this.useFont("normal");
      this.doc.text(this.doc.splitTextToSize(item.label, width - 6), x + 3, this.y + 6);
      this.doc.setTextColor(...INK);
      this.useFont("bold");
      let size = 14;
      this.doc.setFontSize(size);
      while (size > 7 && this.doc.getTextWidth(item.value) > width - 6) {
        size -= 0.5;
        this.doc.setFontSize(size);
      }
      this.doc.text(item.value, x + 3, this.y + 18);
    });
    this.y += 32;
  }

  /**
   * Value rows. The value is primary (bold, ink); the provenance label is
   * deliberately secondary: small, muted and in its own right-hand column, so
   * the report stays readable instead of drowning in parentheses.
   */
  rows(rows: Row[], originLabels?: Record<ValueOrigin, string>) {
    const full = PAGE.width - PAGE.margin * 2;
    const originColumn = originLabels ? 30 : 0;
    rows.forEach((row, index) => {
      const originText = row.origin && originLabels ? originLabels[row.origin] : "";
      this.doc.setFontSize(9.5);
      this.useFont("normal");
      const labelWidth = this.doc.getTextWidth(row.label);
      this.useFont("bold");
      const valueWidth = this.doc.getTextWidth(row.value);

      // Wrap onto a second line when label and value would collide.
      const stacked = labelWidth + valueWidth + originColumn + 10 > full;
      const valueLines = stacked
        ? (this.doc.splitTextToSize(row.value, full - originColumn - 4) as string[])
        : [row.value];
      const height = stacked ? 6 + valueLines.length * 5 : 8;
      this.ensureSpace(height + 1);

      if (index % 2 === 0) {
        this.doc.setFillColor(...CREAM);
        this.doc.rect(PAGE.margin, this.y - 4.5, full, height, "F");
      }
      this.useFont("normal");
      this.doc.setTextColor(...MUTED);
      this.doc.text(row.label, PAGE.margin + 2, this.y);
      const valueRight = PAGE.width - PAGE.margin - 2 - originColumn;
      this.useFont("bold");
      this.doc.setTextColor(...INK);
      if (stacked) {
        valueLines.forEach((line, lineIndex) => {
          this.doc.text(line, valueRight, this.y + 5 + lineIndex * 5, { align: "right" });
        });
      } else {
        this.doc.text(row.value, valueRight, this.y, { align: "right" });
      }
      if (originText) {
        this.useFont("normal");
        // The provenance column is fixed width. Longer translations (Greek,
        // Ukrainian, German) are stepped down and, if still too wide, wrapped
        // inside the column so they can never run into the value.
        let originSize = 6.8;
        this.doc.setFontSize(originSize);
        const columnWidth = originColumn - 2;
        while (originSize > 5 && this.doc.getTextWidth(originText) > columnWidth) {
          originSize -= 0.4;
          this.doc.setFontSize(originSize);
        }
        const originLines = this.doc.splitTextToSize(originText, columnWidth) as string[];
        this.doc.setTextColor(...MUTED);
        const originTop = stacked ? this.y + 5 : this.y;
        originLines.slice(0, 2).forEach((line, lineIndex) => {
          this.doc.text(line, PAGE.width - PAGE.margin - 2, originTop + lineIndex * 2.6, {
            align: "right",
          });
        });
        this.doc.setFontSize(9.5);
      }

      this.y += height;
    });
    this.y += 4;
  }


  monthlyChart(
    values: number[],
    monthLabels: string[],
    locale: string,
    comparison?: number[] | null,
    legend?: { production: string; consumption: string },
  ) {
    const height = 42;
    this.ensureSpace(height + 20);
    const chartWidth = PAGE.width - PAGE.margin * 2;
    const max = Math.max(...values, ...(comparison ?? []), 1);
    const slot = chartWidth / 12;
    const paired = Boolean(comparison && comparison.length === 12);
    const barWidth = paired ? slot / 2 - 1.5 : slot - 3;
    const baseline = this.y + height;

    this.doc.setDrawColor(...LINE);
    this.doc.setLineWidth(0.2);
    this.doc.line(PAGE.margin, baseline, PAGE.margin + chartWidth, baseline);

    values.forEach((value, index) => {
      const slotX = PAGE.margin + index * slot + 1.5;
      const draw = (amount: number, x: number, fill: [number, number, number]) => {
        const barHeight = (amount / max) * height;
        this.doc.setFillColor(...fill);
        this.doc.roundedRect(x, baseline - barHeight, barWidth, barHeight, 0.8, 0.8, "F");
        this.doc.setFontSize(5.5);
        this.doc.setTextColor(...MUTED);
        this.doc.text(
          formatNumber(Math.round(amount), locale).replace(/\s|\u00a0/g, ""),
          x + barWidth / 2,
          baseline - barHeight - 1.5,
          { align: "center" },
        );
      };
      draw(value, slotX, ACCENT);
      if (paired) draw(comparison![index] ?? 0, slotX + barWidth + 1.5, PRIMARY);
      this.doc.setFontSize(6.5);
      this.doc.setTextColor(...MUTED);
      this.doc.text(monthLabels[index] ?? "", slotX + (paired ? slot / 2 - 1.5 : barWidth / 2), baseline + 4, {
        align: "center",
      });
    });
    this.y = baseline + 9;

    if (paired && legend) {
      const entries: Array<[string, [number, number, number]]> = [
        [legend.production, ACCENT],
        [legend.consumption, PRIMARY],
      ];
      let x = PAGE.margin;
      this.doc.setFontSize(7.5);
      entries.forEach(([label, color]) => {
        this.doc.setFillColor(...color);
        this.doc.roundedRect(x, this.y - 2.4, 3, 3, 0.6, 0.6, "F");
        this.doc.setTextColor(...MUTED);
        this.doc.text(label, x + 4.5, this.y);
        x += 5 + this.doc.getTextWidth(label) + 8;
      });
      this.y += 6;
    }
    this.y += 4;
  }

  /**
   * Explanatory note. The height is measured before reserving space, and long
   * notes are split across pages — otherwise the tail of the text is drawn
   * below the page edge and silently disappears.
   */
  paragraph(text: string) {
    if (!text.trim()) return;
    const lineHeight = 4;
    this.useFont("italic");
    this.doc.setFontSize(8.5);
    this.doc.setTextColor(...MUTED);
    let lines = this.doc.splitTextToSize(text, PAGE.width - PAGE.margin * 2) as string[];

    while (lines.length > 0) {
      const available = PAGE.height - PAGE.margin - this.y;
      let fitCount = Math.floor(available / lineHeight);
      if (fitCount < Math.min(2, lines.length)) {
        // Not enough room for a readable chunk — continue on the next page.
        this.doc.addPage();
        this.y = PAGE.margin;
        fitCount = Math.floor((PAGE.height - PAGE.margin * 2) / lineHeight);
      }
      const chunk = lines.slice(0, fitCount);
      this.useFont("italic");
      this.doc.setFontSize(8.5);
      this.doc.setTextColor(...MUTED);
      this.doc.text(chunk, PAGE.margin, this.y);
      this.y += chunk.length * lineHeight;
      lines = lines.slice(fitCount);
    }
    this.y += 4;
  }

  /** Bordered note block, used for the closing "what can affect the outcome" text. */
  noteBox(title: string, text: string) {
    const width = PAGE.width - PAGE.margin * 2;
    this.doc.setFontSize(8.5);
    this.useFont("normal");
    const lines = this.doc.splitTextToSize(text, width - 8) as string[];
    const height = 12 + lines.length * 4;
    this.ensureSpace(height + 4);
    this.doc.setFillColor(...ACCENT_TINT);
    this.doc.setDrawColor(...ACCENT_DEEP);
    this.doc.setLineWidth(0.3);
    this.doc.roundedRect(PAGE.margin, this.y, width, height, 2.5, 2.5, "FD");
    this.useFont("bold");
    this.doc.setFontSize(9);
    this.doc.setTextColor(...PRIMARY);
    this.doc.text(title, PAGE.margin + 4, this.y + 6);
    this.useFont("normal");
    this.doc.setFontSize(8.5);
    this.doc.setTextColor(...INK);
    this.doc.text(lines, PAGE.margin + 4, this.y + 11);
this.y += height + 6;
  }

  /** Installer checklist: drawn checkboxes plus wrapped text, one item per row. */
  checklist(title: string, groups: Array<{ title: string; items: string[] }>) {
    this.sectionTitle(title);
    const width = PAGE.width - PAGE.margin * 2;
    const boxSize = 4;
    const textX = PAGE.margin + boxSize + 5;
    const textWidth = width - boxSize - 7;
    groups.forEach((group) => {
      if (group.title.trim()) {
        this.ensureSpace(22);
        this.y += 2;
        this.doc.setFillColor(...ACCENT);
        this.doc.roundedRect(PAGE.margin, this.y - 4.4, width, 7, 1.2, 1.2, "F");
        this.useFont("bold");
        this.doc.setFontSize(9.5);
        this.doc.setTextColor(...INK);
        this.doc.text(group.title, PAGE.margin + 3, this.y + 0.4);
        this.y += 9;
      }
      this.checklistItems(group.items, boxSize, textX, textWidth);
      this.y += 4;
    });
  }

  private checklistItems(items: string[], boxSize: number, textX: number, textWidth: number) {
    items.forEach((item) => {
      this.useFont("normal");
      this.doc.setFontSize(9);
      const lines = this.doc.splitTextToSize(item, textWidth) as string[];
      const height = lines.length * 4.6 + 4.5;
      this.ensureSpace(height + 2);
      this.doc.setDrawColor(...PRIMARY);
      this.doc.setLineWidth(0.35);
      this.doc.roundedRect(PAGE.margin + 1, this.y - 3.3, boxSize, boxSize, 0.7, 0.7, "D");
      this.doc.setTextColor(...INK);
      this.doc.text(lines, textX, this.y);
      this.y += height;
    });
  }

  /** FAQ page: question in bold primary, answer in muted, on cream blocks. */
  faq(title: string, items: Array<{ q: string; a: string }>) {
    this.sectionTitle(title);
    const width = PAGE.width - PAGE.margin * 2;
    items.forEach((item) => {
      const questionLines = this.doc.splitTextToSize(item.q, width - 6) as string[];
      const answerLines = this.doc.splitTextToSize(item.a, width - 6) as string[];
      const blockHeight = questionLines.length * 5 + answerLines.length * 4 + 9;
      this.ensureSpace(blockHeight + 2);
      this.doc.setFillColor(...CREAM);
      this.doc.roundedRect(PAGE.margin, this.y - 5, width, blockHeight, 2.5, 2.5, "F");
      this.useFont("bold");
      this.doc.setFontSize(9.5);
      this.doc.setTextColor(...PRIMARY);
      this.doc.text(questionLines, PAGE.margin + 3, this.y);
      this.useFont("normal");
      this.doc.setFontSize(8.5);
      this.doc.setTextColor(...MUTED);
      this.doc.text(answerLines, PAGE.margin + 3, this.y + questionLines.length * 5 + 2);
      this.y += blockHeight + 4;
    });
  }

  /**
   * Compact cumulative-value line chart for the calculation period.
   * Presentation only — every point comes from the calculation result.
   */
  cumulativeChart(
    points: Array<{ year: number; value: number }>,
    markers: number[],
    formatValue: (value: number) => string,
    axisLabel: string,
    highlight?: { year: number; label: string } | null,
  ) {
    const height = 36;
    this.ensureSpace(height + 26);
    const width = PAGE.width - PAGE.margin * 2;
    const baseline = this.y + height;
    const maxValue = Math.max(...points.map((p) => p.value), 1);
    const maxYear = Math.max(...points.map((p) => p.year), 1);
    const xFor = (year: number) => PAGE.margin + ((year - 1) / (maxYear - 1 || 1)) * width;
    const yFor = (value: number) => baseline - (value / maxValue) * height;

    this.doc.setDrawColor(...LINE);
    this.doc.setLineWidth(0.2);
    this.doc.line(PAGE.margin, baseline, PAGE.margin + width, baseline);

    // Chosen payback year: vertical guide behind the curve.
    if (highlight) {
      const hx = xFor(highlight.year);
      this.doc.setDrawColor(...PRIMARY);
      this.doc.setLineWidth(0.4);
      this.doc.setLineDashPattern([1, 1], 0);
      this.doc.line(hx, baseline, hx, baseline - height);
      this.doc.setLineDashPattern([], 0);
      this.doc.setFontSize(6.5);
      this.doc.setTextColor(...PRIMARY);
      this.doc.text(highlight.label, hx, baseline - height - 2, {
        align: hx > PAGE.margin + width * 0.6 ? "right" : "left",
      });
    }

    this.doc.setDrawColor(...ACCENT);
    this.doc.setLineWidth(0.7);
    points.forEach((point, index) => {
      if (index === 0) return;
      const previous = points[index - 1]!;
      this.doc.line(xFor(previous.year), yFor(previous.value), xFor(point.year), yFor(point.value));
    });

    this.doc.setFontSize(6.5);
    markers.forEach((year) => {
      const point = points.find((p) => p.year === year);
      if (!point) return;
      const x = xFor(point.year);
      const y = yFor(point.value);
      this.doc.setFillColor(...ACCENT);
      this.doc.circle(x, y, 0.9, "F");
      this.doc.setTextColor(...PRIMARY);
      const align = year === maxYear ? "right" : year === 1 ? "left" : "center";
      this.doc.text(formatValue(point.value), x, y - 2.5, { align });
      this.doc.setTextColor(...MUTED);
      this.doc.text(`${axisLabel} ${year}`, x, baseline + 4, { align });
    });
    if (highlight) {
      const point = points.find((p) => p.year === highlight.year);
      if (point) {
        this.doc.setFillColor(...PRIMARY);
        this.doc.circle(xFor(point.year), yFor(point.value), 1, "F");
      }
    }
    this.y = baseline + 10;
  }

  /**
   * Year-by-year table for the calculation period, laid out in two columns so
   * 30 years fit on one page. Values are pre-formatted by the caller.
   */
  lifetimeTable(
    rows: Array<{
      year: number;
      production: string;
      value: string;
      cumulative: string;
      highlighted?: boolean;
    }>,
    head: { year: string; production: string; value: string; cumulative: string },
  ) {
    const gap = 6;
    const columnWidth = (PAGE.width - PAGE.margin * 2 - gap) / 2;
    const half = Math.ceil(rows.length / 2);
    const columns = [rows.slice(0, half), rows.slice(half)];
    const rowHeight = 5;
    const blockHeight = 6 + half * rowHeight + 2;
    this.ensureSpace(blockHeight + 6);
    const top = this.y;

    columns.forEach((columnRows, columnIndex) => {
      const x = PAGE.margin + columnIndex * (columnWidth + gap);
      const cols = [
        { key: "year" as const, w: columnWidth * 0.14, align: "left" as const },
        { key: "production" as const, w: columnWidth * 0.26, align: "right" as const },
        { key: "value" as const, w: columnWidth * 0.28, align: "right" as const },
        { key: "cumulative" as const, w: columnWidth * 0.32, align: "right" as const },
      ];
      const xAt = (index: number) =>
        x + cols.slice(0, index).reduce((sum, col) => sum + col.w, 0) + cols[index]!.w;

      // Header
      this.doc.setFillColor(...ACCENT_DEEP);
      this.doc.roundedRect(x, top, columnWidth, 5.4, 1, 1, "F");
      this.useFont("bold");
      this.doc.setFontSize(6.5);
      this.doc.setTextColor(...INK);
      this.doc.text(head.year, x + 1.5, top + 3.7);
      cols.slice(1).forEach((col, index) => {
        this.doc.text(head[col.key], xAt(index + 1) - 1.5, top + 3.7, { align: "right" });
      });

      this.useFont("normal");
      columnRows.forEach((row, index) => {
        const rowY = top + 6 + index * rowHeight;
        if (row.highlighted) {
          this.doc.setFillColor(...ACCENT);
          this.doc.roundedRect(x, rowY - 0.2, columnWidth, rowHeight, 0.8, 0.8, "F");
        } else if (index % 2 === 0) {
          this.doc.setFillColor(...CREAM);
          this.doc.rect(x, rowY - 0.2, columnWidth, rowHeight, "F");
        }
        this.doc.setFontSize(6.5);
        this.doc.setTextColor(...(row.highlighted ? PRIMARY : INK));
        this.doc.text(String(row.year), x + 1.5, rowY + 3.3);
        this.doc.setTextColor(...(row.highlighted ? PRIMARY : MUTED));
        this.doc.text(row.production, xAt(1) - 1.5, rowY + 3.3, { align: "right" });
        this.doc.setTextColor(...(row.highlighted ? PRIMARY : INK));
        this.doc.text(row.value, xAt(2) - 1.5, rowY + 3.3, { align: "right" });
        this.useFont("bold");
        this.doc.text(row.cumulative, xAt(3) - 1.5, rowY + 3.3, { align: "right" });
        this.useFont("normal");
      });
    });

    this.y = top + blockHeight + 4;
  }


  /**
   * Compact three-column scenario table for the sensitivity page. The
   * customer's own scenario is drawn on the brand accent in bold. Never breaks
   * the page: the caller keeps all three tables on one sheet.
   */
  sensitivityTable(
    title: string,
    head: [string, string, string],
    rows: Array<{ scenario: string; yearOne: string; investment: string; base: boolean }>,
    note: string,
  ) {
    const x = PAGE.margin;
    const width = PAGE.width - PAGE.margin * 2;
    const right = [x + width * 0.7, x + width - 2];
    const rowHeight = 6.2;

    this.useFont("bold");
    this.doc.setFontSize(9.5);
    this.doc.setTextColor(...PRIMARY);
    this.doc.text(title, x, this.y);
    this.y += 3;

    this.doc.setFillColor(...ACCENT_DEEP);
    this.doc.roundedRect(x, this.y, width, 6, 1, 1, "F");
    this.doc.setFontSize(7.5);
    this.doc.setTextColor(...INK);
    this.doc.text(head[0], x + 2, this.y + 4.1);
    this.doc.text(head[1], right[0]!, this.y + 4.1, { align: "right" });
    this.doc.text(head[2], right[1]!, this.y + 4.1, { align: "right" });
    this.y += 6.6;

    rows.forEach((row, index) => {
      if (row.base) {
        this.doc.setFillColor(...ACCENT);
        this.doc.roundedRect(x, this.y, width, rowHeight, 0.8, 0.8, "F");
      } else if (index % 2 === 0) {
        this.doc.setFillColor(...CREAM);
        this.doc.rect(x, this.y, width, rowHeight, "F");
      }
      this.useFont(row.base ? "bold" : "normal");
      this.doc.setFontSize(8.5);
      this.doc.setTextColor(...(row.base ? PRIMARY : INK));
      this.doc.text(row.scenario, x + 2, this.y + 4.3);
      this.doc.text(row.yearOne, right[0]!, this.y + 4.3, { align: "right" });
      this.useFont("bold");
      this.doc.text(row.investment, right[1]!, this.y + 4.3, { align: "right" });
      this.y += rowHeight;
    });

    this.y += 4.5;
    this.useFont("normal");
    this.doc.setFontSize(8);
    this.doc.setTextColor(...MUTED);
    const lines = this.doc.splitTextToSize(note, width) as string[];
    this.doc.text(lines, x, this.y);
    this.y += lines.length * 3.6 + 7;
  }

  /** Current vertical position, in mm. Used to verify one-page layouts. */
  get cursorY() {
    return this.y;
  }

  footer(appName: string, reportId?: string) {
    const pages = this.doc.getNumberOfPages();
    for (let page = 1; page <= pages; page += 1) {
      this.doc.setPage(page);
      this.useFont("normal");
      this.doc.setFontSize(8);
      this.doc.setTextColor(...MUTED);
      this.doc.text(appName, PAGE.margin, PAGE.height - 10);
      if (reportId) {
        this.doc.text(reportId, PAGE.width / 2, PAGE.height - 10, { align: "center" });
      }
      this.doc.text(`${page} / ${pages}`, PAGE.width - PAGE.margin, PAGE.height - 10, {
        align: "right",
      });
    }
  }
}

/** Unique, human-readable identifier for one generated report. */
export function buildReportId(result: CalculationResult): string {
  const date = isoDateOnly(result.calculatedAt).replace(/-/g, "");
  const random = Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, "0");
  return `MSD-${date}-${random}`;
}


export function buildReportFileName(result: CalculationResult): string {
  return `mr-solar-doc-${isoDateOnly(result.calculatedAt)}.pdf`;
}

export function generateReportBlob(options: ReportOptions): Blob {
  const { result, labels, locale } = options;
  const f = labels.fields;
  /**
   * S5: a missing electricity price is NOT zero. When the economic inputs are
   * incomplete the report states that instead of printing a credible "0".
   */
  const economicsIncomplete = result.economicsStatus === "incomplete";
  const money = (value: number) =>
    economicsIncomplete
      ? labels.economicsRequiresPriceShort
      : formatCurrency(value, locale, options.result.economics.currency);
  /**
   * A per-kWh assumption is only printed when the value really exists. A null
   * / missing value is never formatted as "0,00", and "standard value" is only
   * claimed when there is an actual standard value behind it.
   */
  const rate = (
    value: number | null | undefined,
    availability: "available" | "missing" | "not-applicable",
    source: string,
  ) => {
    if (availability !== "available" || value == null || !Number.isFinite(value)) {
      return labels.economicsRequiresPriceShort;
    }
    const sourceLabel = labels.fields[`valueSource_${source}`] ?? "";
    const amount = `${formatDecimal(value, locale, 2)} ${options.result.economics.currency}/kWh`;
    return sourceLabel ? `${amount} – ${sourceLabel}` : amount;
  };
  /** S6: unverified grid assumptions follow the result into the PDF. */
  const gridUnverified = result.grid.profileStatus !== "verified";
  const currency = result.economics.currency;
  // The address travels with the report, so a Greek or Cyrillic street name must
  // also switch on the bundled subset — not just the translated labels.
  const headerAddress = reportAddress(
    result.location.address,
    result.location.latitude,
    result.location.longitude,
  );
  // Greek and Cyrillic reports use the bundled Unicode subset; Latin reports keep
  // the core fonts so their layout is untouched.
  const report = new ReportDocument(
    reportNeedsUnicodeFont(`${JSON.stringify(labels)}${headerAddress}`),
  );

  report.header(
    labels.title,
    labels.appName,
    headerAddress,
    `${labels.generated}: ${isoDateOnly(result.calculatedAt)}`,
  );


  const investmentValue = result.investment.quotePrice ?? result.investment.maxInvestmentRounded;
  const paybackValue =
    result.investment.quotePaybackYears ?? result.investment.acceptedPaybackYears;
  const priceChangePercent = result.lifetime.annualPriceChangeRate * 100;
  const priceChangeIsFlat = Math.abs(priceChangePercent) < 0.05;
  // Same compass value as the result page's details.
  const roofDirectionDegrees = result.resource.orientationAssumed
    ? defaultCompassAzimuthForLatitude(result.location.latitude)
    : (result.resource.azimuthDegrees ??
      { south: 180, southeast: 135, southwest: 225, east: 90, west: 270, unknown: null }[
        result.resource.orientation
      ]);
  const coordinate = (value: number) =>
    formatNumber(Math.abs(value), locale, { minimumFractionDigits: 5, maximumFractionDigits: 5 });
  // The fuse's theoretical limit is only its own row when it differs from the
  // PV limit the calculation uses — otherwise it repeats the same figure.
  const fuseLimitRows: Row[] =
    formatDecimal(result.presentation.maxAcPowerKw, locale, 1) ===
    formatDecimal(result.pvPowerLimitKw, locale, 1)
      ? []
      : [
          {
            label: f.maxAc,
            value: `${formatDecimal(result.presentation.maxAcPowerKw, locale, 1)} kW`,
            origin: "calculated",
          },
        ];

  // Executive summary: the four figures a homeowner actually decides on.
  report.sectionTitle(labels.summary);
  if (labels.extras && !economicsIncomplete) {
    report.lead(
      labels.extras.conclusion
        .replace("{{kwp}}", `${formatDecimal(result.installedKwp, locale)} kWp`)
        .replace("{{amount}}", money(result.investment.maxInvestmentRounded))
        .replace("{{years}}", formatNumber(result.investment.acceptedPaybackYears, locale)),
    );
  }
  report.highlights([
    {
      label: f.installedDc,
      value: `${formatDecimal(result.installedKwp, locale)} kWp (${result.panelCount} ${f["panelsUnit"]})`,
    },
    {
      label: f.annualProduction,
      value: `${formatNumber(result.presentation.annualProductionKwh, locale)} kWh`,
    },
    {
      label: f["annualValue"] ?? f.savings,
      value: money(result.presentation.annualSavings),
    },
    {
      label: f["investment"] ?? f["maxInvestment"] ?? "",
      value: money(investmentValue),
    },
  ]);
  report.rows([
    {
      label: f["acceptedPayback"] ?? f["paybackTime"] ?? "",
      value: economicsIncomplete
        ? labels.economicsRequiresPriceShort
        : `${Number.isInteger(Math.round(paybackValue * 10) / 10) ? formatNumber(Math.round(paybackValue), locale) : formatDecimal(paybackValue, locale, 1)} ${f["yearsUnit"] ?? ""}`,
    },
    {
      label: (f["savings30"] ?? f.savings).replace(
        "{{years}}",
        String(result.lifetime.periodYears),
      ),
      value: money(Math.round(result.lifetime.totalEconomicValue)),
    },
    { label: f.inverter, value: formatInverterPower(result, locale) },
  ]);
  if (economicsIncomplete) report.paragraph(labels.economicsRequiresPrice);

  // Annual balance: production vs consumption, from the same presentation values
  // used by the results page and the monthly chart.
  const consumptionKwh = result.presentation.annualConsumptionKwh;
  const productionKwh = result.presentation.annualProductionKwh;
  const balanceKwh = productionKwh - consumptionKwh;
  const ratioPercent = result.presentation.productionCoveragePercent;
  report.sectionTitle(f["balanceTitle"] ?? "");
  report.highlights([
    {
      label: f["balanceConsumption"] ?? f.annualConsumption,
      value: `${formatNumber(consumptionKwh, locale)} kWh`,
    },
    {
      label: f["balanceProduction"] ?? f.annualProduction,
      value: `${formatNumber(productionKwh, locale)} kWh`,
    },
    {
      label: f["balanceDiff"] ?? "",
      value: `${balanceKwh > 0 ? "+" : ""}${formatNumber(balanceKwh, locale)} kWh`,
    },
    {
      label: f["balanceRatio"] ?? "",
      value: `${formatNumber(ratioPercent, locale)} %`,
    },
  ], "light");
  report.paragraph(
    (f["balanceNote"] ?? "").replace("{{percent}}", formatNumber(ratioPercent, locale)),
  );

  // Payback scenarios as cards, directly under the annual balance: the reader
  // sees the investment ceiling for each payback time before any technical
  // detail. Same engine values as the results page.
  // Reports with a sensitivity page show them there, next to the other
  // "what if" tables; older reports keep them on the first page.
  const hasSensitivityPage = !!(result.sensitivity && labels.sensitivity && !economicsIncomplete);
  const renderPaybackScenarios = () => {
    if (economicsIncomplete || result.investmentScenarios.length <= 1) return;
    // Title, one row of cards and a short help text.
    report.softBreak(52);
    report.sectionTitle(f["paybackScenariosTitle"] ?? "");
    report.highlights(
      result.investmentScenarios.map((scenario) => ({
        label: `${formatNumber(scenario.paybackYears, locale)} ${f["yearsUnit"] ?? ""}${
          scenario.selected ? ` \u00b7 ${f["paybackScenarioSelected"] ?? ""}` : ""
        }`,
        value: money(scenario.maxInvestmentRounded),
        accent: scenario.selected,
      })),
      "light",
    );
    report.paragraph(f["paybackScenariosHelp"] ?? "");
  };
  if (!hasSensitivityPage) renderPaybackScenarios();

  // Method line: mirrors the assumptions actually used, so the summary can never
  // claim "unchanged values" while the projection applies a yearly change.
  report.paragraph(
    (priceChangeIsFlat ? (f["summaryMethodFlat"] ?? "") : (f["summaryMethodTrend"] ?? ""))
      .replace(
        "{{degradation}}",
        formatDecimal(result.lifetime.annualDegradationRate * 100, locale, 1),
      )
      .replace("{{priceChange}}", formatDecimal(priceChangePercent, locale, 1)),
  );

  // Page 2 starts with the recommended sizing.
  report.pageBreak();


  if (gridUnverified) {
    report.paragraph(`${labels.gridUnverifiedTitle}: ${labels.gridUnverifiedWarning}`);
  }
  report.sectionTitle(labels.extras?.sectionSystem ?? labels.sizing);
  report.rows(
    [
      {
        label: f.installedDc,
        value: `${formatDecimal(result.installedKwp, locale)} kWp`,
        origin: "calculated",
      },
      ...(labels.solarPanelCountLabel
        ? [
            {
              label: labels.solarPanelCountLabel,
              value: formatNumber(result.panelCount, locale),
              origin: "calculated" as ValueOrigin,
            },
          ]
        : []),
      ...(f["panelPower"]
        ? [
            {
              label: f["panelPower"],
              value: `${formatNumber(result.panelPowerKwp * 1000, locale)} Wp`,
              origin: "assumed" as ValueOrigin,
            },
          ]
        : []),
      {
        label: f.inverter,
        value: formatInverterPower(result, locale),
        origin: "calculated",
      },
      {
        label: f.dcAcRatio,
        value: formatDecimal(result.dcAcRatio, locale, 2),
        origin: "calculated",
      },
      {
        label: f.oversizing,
        value: `${formatDecimal(result.oversizingPercent, locale)} %`,
        origin: "calculated",
      },
      ...((): Array<{ label: string; value: string; origin: "calculated" }> => {
        const text = inverterChoiceText(result.inverterChoice, f as unknown as Record<string, string>, (value, digits) =>
          formatDecimal(value, locale, digits),
        );
        return text ? [{ label: f["inverterChoice"] ?? "", value: text, origin: "calculated" }] : [];
      })(),
    ],
  );
  if (labels.extras) report.sectionTitle(labels.extras.sectionRoofGrid);
  report.rows(
    [
      {
        label: f.orientation,
        value:
          roofDirectionDegrees != null
            ? `${formatNumber(roofDirectionDegrees, locale)}°${labels.azimuthHint ? ` – ${labels.azimuthHint}` : ""}`
            : (f[`orientation_${result.resource.orientation}`] ?? result.resource.orientation),
        origin: result.resource.orientationAssumed ? "assumed" : "user",
      },
      {
        label: f.tilt,
        value:
          result.resource.tiltDegrees !== null
            ? `${formatNumber(result.resource.tiltDegrees, locale)}°`
            : "-",
        origin: result.resource.tiltAssumed ? "assumed" : "user",
      },
      {
        label:
          result.connection?.type === "contracted-kva"
            ? (f["connectionKva"] ?? f.mainFuse)
            : result.connection?.type === "contracted-kw"
              ? (f["connectionKw"] ?? f.mainFuse)
              : f.mainFuse,
        value:
          formatConnectionCapacity(result.connection, locale) ??
          `${result.mainFuseAmp ?? "-"} A`,
        origin: "user",
      },
      {
        label: f["gridConnection"] ?? "",
        value: (f["gridConnectionValue"] ?? "{{voltage}} V, {{phases}}")
          .replace("{{voltage}}", formatNumber(result.grid.voltageV, locale))
          .replace("{{phases}}", String(result.grid.phases)),
        origin: "assumed",
      },
      ...fuseLimitRows,
      ...(labels.pvLimitLabel
        ? [
            {
              label: labels.pvLimitLabel,
              value: `${formatDecimal(result.pvPowerLimitKw, locale)} kW`,
              origin: "calculated" as ValueOrigin,
            },
            ...(labels.bindingLimitLabel
              ? [
                  {
                    label: labels.bindingLimitLabel,
                    value: labels.bindingLimitValue ?? "",
                    origin: "calculated" as ValueOrigin,
                  },
                ]
              : []),
          ]
        : []),
    ],
  );

  // The method note must describe the user's actual grid profile, never a
  // fixed 400 V three-phase assumption — and the fuse formula only applies to
  // ampere markets. Contracted kVA/kW is a total that is used directly.
  const noteKind = gridMethodNoteKind({
    inputType: result.connection?.type ?? null,
    serviceType: result.grid.serviceType,
    voltageV: result.grid.voltageV,
  });
  const gridNote =
    noteKind === "contracted"
      ? (f["gridMethodNoteContracted"] ?? "")
      : noteKind === "default"
        ? (f["gridMethodNote"] ?? "")
        : (f["gridMethodNoteDynamic"] ?? f["gridMethodNote"] ?? "")
            .replaceAll("{{voltage}}", formatNumber(result.grid.voltageV, locale))
            .replaceAll("{{phases}}", String(result.grid.phases))
            .replaceAll(
              "{{factor}}",
              formatDecimal(gridAcDisplayFactor(result.grid.serviceType), locale, 2),
            );

  report.paragraph(gridNote);
  // Explanations that belong to the limits above, stated once in the report.
  if (labels.limitReason) report.paragraph(labels.limitReason);
  if (labels.simplifiedProcessNote) report.paragraph(labels.simplifiedProcessNote);
  if (labels.panelAssumptionLines?.length) {
    if (labels.panelAssumptionTitle) report.subheading(labels.panelAssumptionTitle);
    for (const line of labels.panelAssumptionLines) report.paragraph(line);
  }

  // Production continues on the sizing page; the rows and the chart fit below.
  report.softBreak(110);

  report.sectionTitle(labels.production);
  report.rows(
    [
      {
        label: f.specificYield,
        value: `${formatNumber(result.resource.annualKwhPerKwp, locale)} kWh/kWp`,
        origin: "external",
      },
      {
        label: f.annualProduction,
        value: `${formatNumber(result.presentation.annualProductionKwh, locale)} kWh`,
        origin: "calculated",
      },
      { label: f.dataSource, value: result.resource.dataSource, origin: "external" },
    ],
  );
  report.paragraph(f["specificYieldNote"] ?? "");

  report.monthlyChart(
    result.monthlyProductionKwh,
    labels.months,
    locale,
    chartMonthlyConsumption(result),
    {
      production: labels.chartProduction,
      // Estimated bars are labelled as such, like on the result page.
      consumption:
        chartConsumptionIsEstimated(result) && labels.estimatedBadge
          ? `${labels.chartConsumption} (${labels.estimatedBadge})`
          : labels.chartConsumption,
    },
  );

  // Page 3: how the electricity is used, what it is worth and on which
  // assumptions — one continuous story before the long-term pages.
  report.pageBreak();
  const consumptionRows: Row[] = [
    {
      label: f.annualConsumption,
      value: `${formatNumber(result.presentation.annualConsumptionKwh, locale)} kWh`,
      origin: "user",
    },
  ];
  if (labels.consumptionShape) {
    consumptionRows.splice(1, 0, {
      label: f["consumptionShape"] ?? f.dataSource,
      value: labels.consumptionShape,
      origin: "user",
    });
  }

  // "Your solar electricity": self-consumption rate vs self-sufficiency rate.
  // Both come straight from the calculation result and are never mixed up.
  const selfConsumptionOrigin: ValueOrigin =
    result.selfConsumptionSource === "standard-assumption"
      ? "assumed"
      : result.selfConsumptionSource === "user-override"
        ? "user"
        : "calculated";
  report.sectionTitle(f["solarShareTitle"] ?? f.selfConsumption);
  report.rows(
    [
      // The household's own use opens the section it is compared against.
      ...consumptionRows,
      {
        label: f["selfConsumptionRate"] ?? f.selfConsumption,
        value: `${formatNumber(result.presentation.selfConsumptionPercent, locale)} %`,
        origin: selfConsumptionOrigin,
      },
      // Derived from the self-consumption rate — a calculated result, never
      // something the user stated.
      {
        label: f.selfConsumption,
        value: `${formatNumber(result.presentation.selfConsumptionKwh, locale)} kWh`,
        origin: "calculated",
      },
      {
        label: f.exported,
        value: `${formatNumber(result.presentation.exportedKwh, locale)} kWh`,
        origin: "calculated",
      },
      {
        label: f["selfSufficiencyRate"] ?? "",
        value: `${formatNumber(Math.round(result.selfSufficiencyRate * 100), locale)} %`,
        origin: "calculated",
      },

    ],
  );
  report.paragraph(
    `${f["selfConsumptionRateNote"] ?? ""} ${f["selfSufficiencyRateNote"] ?? ""}`,
  );



  report.softBreak(80);
  report.sectionTitle(labels.extras?.sectionSolarValue ?? labels.economics);
  report.rows(
    [
      {
        label: f["selfConsumptionValue"] ?? f.selfConsumption,
        value: money(result.presentation.selfConsumptionValue),
        origin: "calculated",
      },
      {
        label: f["exportValue"] ?? f.exported,
        value: money(result.presentation.exportValue),
        origin: "calculated",
      },
      {
        label: f["totalAnnualBenefit"] ?? f.economicValue,
        value: money(result.presentation.annualSavings),
        origin: "calculated",
      },
    ],
  );

  report.rows(
    [
      {
        label: f["acceptedPayback"] ?? "",
        value: `${formatNumber(result.investment.acceptedPaybackYears, locale)} ${f["yearsUnit"] ?? ""}`,
        origin: "user",
      },
      {
        label: f["maxInvestment"] ?? "",
        value: money(result.investment.maxInvestmentRounded),
        origin: "calculated",
      },
    ],
  );
  if (result.investment.quotePrice != null) {
    report.rows(
      [
        {
          label: f["quotePrice"] ?? "",
          value: formatCurrency(result.investment.quotePrice, locale, currency),
          origin: "user",
        },
        {
          label: f["quotePayback"] ?? "",
          value:
            result.investment.quotePaybackYears != null
              ? `${formatDecimal(result.investment.quotePaybackYears, locale, 1)} ${f["yearsUnit"] ?? ""}`
              : "-",
          origin: "calculated",
        },
      ],
    );
  }
  // Payback scenarios are presented as cards on page 1, not repeated here.


  report.paragraph(f["investmentNote"] ?? "");
  if (result.investment.quotePrice != null) report.paragraph(labels.quoteNote);
  report.softBreak(60);
  report.sectionTitle(labels.extras?.sectionAssumptions ?? f["keyAssumptions"] ?? labels.assumptions);
  if (gridUnverified) {
    report.paragraph(`${labels.gridUnverifiedTitle}: ${labels.gridUnverifiedWarning}`);
  }
  const selfConsumptionSourceLabel =
    f[`selfConsumptionSource_${result.selfConsumptionSource}`] ?? "";

  report.subheading(f["assumptionsProduction"] ?? "");
  report.rows(
    [
      {
        label: f["degradation"] ?? "",
        value: `${formatDecimal(result.lifetime.annualDegradationRate * 100, locale, 1)} % ${f["perYearShort"] ?? ""}`,
        origin: "assumed",
      },
      {
        label: f["calculationPeriod"] ?? "",
        value: `${result.lifetime.periodYears} ${f["yearsUnit"] ?? ""}`,
        origin: "assumed",
      },
    ],
    labels.origin,
  );

  report.subheading(f["assumptionsEconomy"] ?? "");
  report.rows(
    [
      {
        label: f["selfConsumptionShare"] ?? f.selfConsumption,
        value: `${formatNumber(result.presentation.selfConsumptionPercent, locale)} % – ${selfConsumptionSourceLabel}`,
        origin: selfConsumptionOrigin,
      },
      {
        label: f["selfConsumedValueRate"] ?? f.assumedPrice,
        value: rate(
          result.economics.selfConsumedValuePerKwh,
          result.economics.availability.selfConsumedValue,
          result.economics.selfConsumedValueSource,
        ),
        origin: result.economics.selfConsumedValueSource === "user-override" ? "user" : "assumed",
      },
      {
        label: f["exportValueRate"] ?? f.assumedPrice,
        value: rate(
          result.economics.exportValuePerKwh,
          result.economics.availability.exportValue,
          result.economics.exportValueSource,
        ),
        origin: result.economics.exportValueSource === "user-override" ? "user" : "assumed",
      },
      {
        label: f["priceChange"] ?? "",
        value: `${formatDecimal(priceChangePercent, locale, 1)} % ${f["perYearShort"] ?? ""}`,
        origin: "assumed",
      },
    ],
    labels.origin,
  );
  if (labels.selfConsumptionMode?.note) report.paragraph(labels.selfConsumptionMode.note);
  if (labels.selfConsumptionCappedNote) {
    report.paragraph(labels.selfConsumptionCappedNote);
  }

  report.paragraph(
    (priceChangeIsFlat
      ? (f["priceChangeNoteFlat"] ?? "")
      : (f["priceChangeNoteTrend"] ?? "")
    ).replaceAll(
      "{{priceChange}}",
      `${priceChangePercent > 0 ? "+" : ""}${formatDecimal(priceChangePercent, locale, 1)}`,
    ),
  );



  // ── Long-term development page ───────────────────────────────────────────
  // Everything below is read straight from result.lifetime (the same projection
  // the results page uses). No economics are recomputed here.
  let running = 0;
  const cumulative = result.lifetime.years.map((year) => {
    running += year.economicValue;
    return { year: year.year, value: running };
  });
  const periodYears = result.lifetime.periodYears;
  const paybackYear = Math.round(
    result.investment.quotePaybackYears ?? result.investment.acceptedPaybackYears,
  );
  const markerYears = [1, 10, 20, periodYears].filter(
    (year, index, all) => year <= periodYears && all.indexOf(year) === index,
  );
  const cumulativeAt = (year: number) =>
    cumulative.find((point) => point.year === year)?.value ?? 0;
  const productionAt = (year: number) =>
    result.lifetime.years.find((entry) => entry.year === year)?.productionKwh ?? 0;

  report.pageBreak();
  report.sectionTitle(
    (f["lifetimeTitle"] ?? f["longTermChartTitle"] ?? "").replace(
      "{{years}}",
      String(periodYears),
    ),
  );
  if (economicsIncomplete) {
    report.paragraph(labels.economicsRequiresPrice);
  } else
  report.cumulativeChart(
    cumulative,
    markerYears,
    (value) => formatCurrency(Math.round(value), locale, currency),
    f["yearShort"] ?? "",
    paybackYear > 1 && paybackYear <= periodYears
      ? {
          year: paybackYear,
          label: (f["lifetimePaybackMarker"] ?? "").replace(
            "{{years}}",
            formatNumber(paybackYear, locale),
          ),
        }
      : null,
  );
  // Year 1 next to the accumulated milestones: the difference between "per year"
  // and "over the whole period" must be obvious at a glance.
  report.highlights([
    {
      label: f["lifetimeYearOne"] ?? f["annualValue"] ?? "",
      value: money(Math.round(cumulativeAt(1))),
    },
    ...[10, 20, periodYears]
      .filter((year, index, all) => year <= periodYears && all.indexOf(year) === index)
      .map((year) => ({
        label: (f["lifetimeAfterYears"] ?? "").replace("{{years}}", String(year)),
        value: money(Math.round(cumulativeAt(year))),
      })),
  ]);

  report.lifetimeTable(
    result.lifetime.years.map((entry) => ({
      year: entry.year,
      production: `${formatNumber(Math.round(entry.productionKwh), locale)}`,
      value: money(Math.round(entry.economicValue)),
      cumulative: money(Math.round(cumulativeAt(entry.year))),
      highlighted: entry.year === paybackYear,
    })),
    {
      year: f["yearShort"] ?? "",
      production: f["lifetimeColProduction"] ?? "",
      value: f["lifetimeColValue"] ?? "",
      cumulative: f["lifetimeColCumulative"] ?? "",
    },
  );
  // Ties the highlighted year in the table to the investment level, so the two
  // figures read as one calculation instead of two.
  if (!economicsIncomplete && paybackYear >= 1 && paybackYear <= periodYears) {
    report.paragraph(
      (f["lifetimeInvestmentLink"] ?? "")
        .replace("{{years}}", formatNumber(paybackYear, locale))
        .replace("{{amount}}", money(result.investment.maxInvestmentRounded)),
    );
  }

  report.paragraph(
    (f["lifetimeNote"] ?? "")
      .replaceAll("{{years}}", String(periodYears))
      .replace(
        "{{degradation}}",
        formatDecimal(result.lifetime.annualDegradationRate * 100, locale, 1),
      )
      .replace(
        "{{priceChange}}",
        formatDecimal(result.lifetime.annualPriceChangeRate * 100, locale, 1),
      ),
  );


  // ── Sensitivity analysis (own page) ──────────────────────────────────────
  // Only calculations that carry the engine's sensitivity tables get the page,
  // so reports bought before the feature existed are rendered unchanged.
  const sensitivity = result.sensitivity;
  const sc = labels.sensitivity;
  if (sensitivity && sc && !economicsIncomplete) {
    const signed = (value: number, digits: number) =>
      `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatDecimal(Math.abs(value), locale, digits)}`;
    const trim = (value: number, digits: number) =>
      Number.isInteger(Math.round(value * 10 ** digits) / 10 ** digits)
        ? formatNumber(Math.round(value), locale)
        : formatDecimal(value, locale, digits);
    const points = (delta: number, digits: number) =>
      sc.points.replace(
        "{{value}}",
        Number.isInteger(Math.round(delta * 10 ** digits) / 10 ** digits)
          ? signed(Math.round(delta), 0)
          : signed(delta, digits),
      );
    const tableRows = (rows: SensitivityRow[], scenario: (row: SensitivityRow) => string) =>
      rows.map((row) => ({
        scenario: scenario(row),
        // The customer's own row repeats the report's ordinary figures exactly.
        yearOne: money(
          row.base ? result.presentation.annualSavings : Math.round(row.firstYearValue),
        ),
        investment: money(
          row.base ? result.investment.maxInvestmentRounded : row.maxInvestmentRounded,
        ),
        base: row.base,
      }));
    const head: [string, string, string] = [
      sc.colScenario,
      sc.colYearOne,
      sc.colMaxInvestment.replace(
        "{{years}}",
        formatNumber(sensitivity.acceptedPaybackYears, locale),
      ),
    ];

    report.pageBreak();
    report.sectionTitle(sc.title);
    report.paragraph(sc.intro);
    report.sensitivityTable(
      sc.selfTitle,
      head,
      tableRows(sensitivity.selfConsumption, (row) =>
        row.base
          ? `${sc.baseSelf} (${formatNumber(result.presentation.selfConsumptionPercent, locale)} %)`
          : `${points(Math.round(row.actual * 100) - result.presentation.selfConsumptionPercent, 0)} (${formatNumber(Math.round(row.actual * 100), locale)} %)`,
      ),
      sc.selfNote,
    );
    report.sensitivityTable(
      sc.priceTitle,
      head,
      tableRows(sensitivity.electricityPrice, (row) =>
        row.base ? sc.basePrice : `${signed(Math.round(row.delta * 100), 0)} %`,
      ),
      sc.priceNote,
    );
    report.sensitivityTable(
      sc.growthTitle,
      head,
      tableRows(sensitivity.priceGrowth, (row) => {
        const actual = sc.perYear.replace("{{value}}", trim(row.actual * 100, 1));
        return row.base
          ? `${sc.baseGrowth} (${actual})`
          : `${points(row.delta * 100, 1)} (${actual})`;
      }),
      sc.growthNote,
    );
    renderPaybackScenarios();
  }


  // Installer checklist gets its own page: it is the last hands-on takeaway
  // before the explanatory FAQ page.
  if (labels.installerChecklistItems.length > 0) {
    report.pageBreak();
    const checklistItems = labels.installerChecklistItems.map((item) =>
        item
          .replaceAll("{{acPower}}", `${formatInverterPower(result, locale)} AC`)
          .replaceAll(
            "{{production}}",
            `${formatNumber(result.presentation.annualProductionKwh, locale)} kWh ${f["perYearShort"] ?? ""}`.trim(),
          )
          .replaceAll("{{kwp}}", `${formatDecimal(result.installedKwp, locale)} kWp`)
          .replaceAll("{{investment}}", money(result.investment.maxInvestmentRounded)),
      );
    // Fixed order of the translated list: roof, electrical, quote.
    const pick = (indexes: number[]) =>
      indexes.map((index) => checklistItems[index]).filter((item): item is string => !!item);
    const grouped = [
      { title: labels.extras?.groupRoof ?? "", items: pick([0, 1, 8]) },
      { title: labels.extras?.groupElectrical ?? "", items: pick([2, 3, 5, 6]) },
      { title: labels.extras?.groupQuote ?? "", items: pick([4, 7, 9, 10, 11]) },
    ];
    const rest = checklistItems.slice(12);
    report.checklist(labels.installerChecklistTitle, [
      ...(labels.extras ? grouped : [{ title: "", items: checklistItems.slice(0, 12) }]),
      ...(rest.length > 0 ? [{ title: "", items: rest }] : []),
    ]);
  }

  // FAQ closes the report; the metadata is a discreet closing line, not a page.
  report.pageBreak();
  report.faq(labels.faqTitle, labels.faqItems);
  // Closes the explanations: what can make the real outcome differ.
  report.noteBox(
    f["uncertaintyTitle"] ?? "",
    `${f["uncertaintyText"] ?? ""} ${labels.disclaimer}`,
  );

  const reportId = buildReportId(result);
  report.paragraph(
    `${f["reportId"] ?? ""}: ${reportId} · ${labels.generated}: ${isoDateOnly(result.calculatedAt)} · ${f.calculationVersion}: ${result.calculationVersion}`,
  );
  report.footer(labels.appName, reportId);


  return report.doc.output("blob");
}

/** Generate and hand off to the native share sheet, or download in the browser. */
export async function exportReport(options: ReportOptions): Promise<ShareOutcome> {
  const blob = generateReportBlob(options);
  return shareFile({
    blob,
    fileName: buildReportFileName(options.result),
    mimeType: "application/pdf",
    title: options.labels.title,
  });
}
