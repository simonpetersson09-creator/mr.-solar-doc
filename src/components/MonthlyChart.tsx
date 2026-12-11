import { useTranslation } from "react-i18next";

interface MonthlyChartProps {
  values: number[];
  labels: string[];
  locale: string;
  /** Optional monthly consumption to compare against production. */
  comparison?: number[] | null;
  productionLabel?: string;
  comparisonLabel?: string;
  /** Renders light text/bars for use on the forest-green glass cards. */
  onDark?: boolean;
}

/** Compact chart label — no thousands grouping, so values fit narrow columns. */
function compactNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    useGrouping: false,
  }).format(Number.isFinite(value) ? value : 0);
}

export function MonthlyChart({
  values,
  labels,
  locale,
  comparison,
  productionLabel,
  comparisonLabel,
  onDark = false,
}: MonthlyChartProps) {
  const { t } = useTranslation();
  const ariaLabel = t("chart.productionAria");
  const hasComparison = !!comparison && comparison.length === values.length;
  const max = Math.max(...values, ...(hasComparison ? comparison! : []), 1);
  const textClass = onDark ? "text-white/60" : "text-muted-foreground";
  const legendClass = onDark ? "text-white/70" : "text-muted-foreground";

  return (
    <div className="w-full">
      <div
        className="flex w-full items-end justify-between gap-1 overflow-hidden"
        role="img"
        aria-label={productionLabel ?? ariaLabel}
      >
        {values.map((value, index) => (
          <div
            key={labels[index]}
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
          >
            <span
              className={`chart-value-fade w-full text-center text-[10px] tabular-nums ${textClass}`}
              style={{ animationDelay: `${index * 90 + 350}ms` }}
            >
              {compactNumber(value, locale)}
            </span>
            <div className="flex h-32 w-full items-end justify-center gap-0.5">
              <div
                className={`chart-bar-grow rounded-t-md ${onDark ? "chart-bar-production" : "bg-accent"} ${hasComparison ? "w-1/2" : "w-full"}`}
                style={{ height: `${Math.max((value / max) * 100, 2)}%`, animationDelay: `${index * 90}ms` }}
              />
              {hasComparison ? (
                <div
                  className={`chart-bar-grow w-1/2 rounded-t-md ${onDark ? "chart-bar-consumption" : "bg-muted-foreground/60"}`}
                  style={{
                    height: `${Math.max(((comparison![index] ?? 0) / max) * 100, 2)}%`,
                    animationDelay: `${index * 90 + 45}ms`,
                  }}
                />
              ) : null}
            </div>
            <span className={`w-full truncate text-center text-[10px] ${textClass}`}>
              {labels[index]}
            </span>
          </div>
        ))}
      </div>

      {hasComparison ? (
        <div
          className={`mt-3 flex flex-wrap items-center justify-center gap-4 text-xs ${legendClass}`}
        >
          <span className="inline-flex items-center gap-1.5">
            <span className={`size-2.5 rounded-sm ${onDark ? "chart-bar-production" : "bg-accent"}`} />
            {productionLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`size-2.5 rounded-sm ${onDark ? "chart-bar-consumption" : "bg-muted-foreground/60"}`}
            />
            {comparisonLabel}
          </span>
        </div>
      ) : null}
    </div>
  );
}