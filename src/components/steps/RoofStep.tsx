import { useTranslation } from "react-i18next";
import { ArrowRight, Loader2, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { StepShell } from "@/components/StepShell";
import { RoofDial } from "@/components/RoofDial";
import { sunRating } from "@/lib/sun-rating";
import { useSolarResource } from "@/hooks/use-solar-resource";
import { useAppLocale } from "@/hooks/use-app-locale";
import { formatNumber } from "@/lib/format";
import { useWizardStore } from "@/state/wizard-store";
import { haptic } from "@/services/native-service";
import { describePvgisError } from "@/lib/pvgis-error";
import type { Orientation } from "@/lib/calc/types";
import { useEffect } from "react";
import { trackDetail } from "@/services/stats";

/** Compass azimuth (0=N, clockwise) for each preset orientation. */
const ORIENTATION_COMPASS: Record<Exclude<Orientation, "unknown">, number> = {
  south: 180,
  southeast: 135,
  southwest: 225,
  east: 90,
  west: 270,
};

/** Nearest preset orientation for a given compass azimuth. */
function nearestOrientation(compass: number): Exclude<Orientation, "unknown"> {
  let best: Exclude<Orientation, "unknown"> = "south";
  let bestDiff = Infinity;
  for (const [orientation, deg] of Object.entries(ORIENTATION_COMPASS) as [
    Exclude<Orientation, "unknown">,
    number,
  ][]) {
    const diff = Math.min(Math.abs(compass - deg), 360 - Math.abs(compass - deg));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = orientation;
    }
  }
  return best;
}

const TILT_PRESETS = [0, 15, 30, 45] as const;

interface RoofStepProps {
  totalSteps: number;
  onBack: () => void;
  onNext: () => void;
}

export function RoofStep({ totalSteps, onBack, onNext }: RoofStepProps) {
  const { t } = useTranslation();
  const { locale } = useAppLocale();
  const location = useWizardStore((s) => s.location);
  const orientation = useWizardStore((s) => s.orientation);
  const tiltDegrees = useWizardStore((s) => s.tiltDegrees);
  const azimuthDegrees = useWizardStore((s) => s.azimuthDegrees);
  const setRoof = useWizardStore((s) => s.setRoof);
  const setResource = useWizardStore((s) => s.setResource);

  const dialValue =
    azimuthDegrees ??
    (orientation !== "unknown" ? ORIENTATION_COMPASS[orientation] : 180);

  const query = useSolarResource({
    latitude: location?.latitude,
    longitude: location?.longitude,
    orientation,
    tiltDegrees,
    azimuthDegrees,
  });

  const pvgisError = describePvgisError(query.error);

  useEffect(() => {
    setResource(query.data ?? null);
  }, [query.data, setResource]);

  

// Anonymous statistics: which kind of solar-data problem was shown.
  const solarErrorShown = query.isError;
  useEffect(() => {
    if (!solarErrorShown) return;
    trackDetail("error_shown", pvgisError.kind === "over-sea" ? "solar_over_sea"
      : pvgisError.kind === "outside-coverage" ? "solar_outside_coverage" : "solar_data_failed", 2);
  }, [solarErrorShown, pvgisError.kind]);

  const handleDialChange = (degrees: number) => {
    setRoof(nearestOrientation(degrees), tiltDegrees, degrees);
  };

  return (
    <StepShell
      step={2}
      totalSteps={totalSteps}
      title={t("roof.headline")}
      onBack={onBack}
      footer={
        <Button
          className="font-display h-12 w-full rounded-full bg-primary text-[15px] font-bold text-primary-foreground shadow-lg hover:bg-primary/90"
          size="lg"
          disabled={!query.data}
          onClick={() => {
            void haptic("medium");
            onNext();
          }}
        >
          {t("common.next")}
          <ArrowRight className="size-4 text-accent" />
        </Button>
      }
    >
      <div className="relative">
        <RoofDial value={dialValue} onChange={handleDialChange} />
        <div className="mt-2 flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-1.5 text-sm font-bold text-primary-foreground shadow-lg">
            {t(`roof.orientations.${nearestOrientation(dialValue)}`)}
            <span className="font-display text-accent tabular-nums">{dialValue}°</span>
          </span>
        </div>
      </div>

      <div className="card-elevated flex items-center gap-3 rounded-3xl border bg-card px-4 py-3">
        <TiltIcon degrees={tiltDegrees ?? 30} />
        <div className="min-w-0 flex-1">
          <Label className="text-xs text-muted-foreground">{t("roof.tilt")}</Label>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {TILT_PRESETS.map((deg) => {
              const on = (tiltDegrees ?? 30) === deg;
              return (
                <button
                  key={deg}
                  type="button"
                  onClick={() => {
                    void haptic("light");
                    setRoof(orientation, deg, azimuthDegrees);
                  }}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    on ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {deg === 0 ? t("roof.tiltFlat") : `${deg}°`}
                </button>
              );
            })}
            <label className="flex items-center justify-center rounded-xl border border-dashed bg-card px-2.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={90}
                aria-label={t("roof.tilt")}
                value={tiltDegrees ?? 30}
                onChange={(e) => {
                  const n = Math.round(Number(e.target.value));
                  if (!Number.isFinite(n)) return;
                  setRoof(orientation, Math.min(90, Math.max(0, n)), azimuthDegrees);
                }}
                onFocus={(e) => e.target.select()}
                className="w-[2.2ch] [appearance:textfield] bg-transparent py-1.5 text-right text-xs font-bold tabular-nums outline-hidden [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="text-xs font-bold">°</span>
            </label>
          </div>
        </div>
      </div>

      <div className="glass-primary flex items-center gap-3 rounded-3xl px-4 py-3">
        <Sun className="size-7 shrink-0" />
        <div className="min-w-0 flex-1">
          {query.isError && !query.data ? (
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t("common.retry")}
            </Button>
          ) : query.data ? (
            <p className={`leading-none transition-opacity ${query.isFetching ? "opacity-40" : ""}`}>
              <span className="font-display text-2xl font-extrabold tabular-nums">
                {formatNumber(query.data.annualKwhPerKwp, locale)}
              </span>{" "}
              <span className="text-xs font-semibold">{t("roof.unitFriendly")}</span>
            </p>
          ) : (
            <Loader2 className="size-5 animate-spin" />
          )}
        </div>
        {query.data && (
          <span className="shrink-0 rounded-full bg-foreground/10 px-2.5 py-1 text-[11px] font-extrabold">
            {t(`roof.rating.${sunRating(query.data.annualKwhPerKwp)}`)}
          </span>
        )}
      </div>
      {query.isError && (
        <p className="text-center text-[11px] leading-snug text-muted-foreground">
          {pvgisError.kind === "over-sea"
            ? t("roof.errorOverSea")
            : pvgisError.kind === "outside-coverage"
              ? t("roof.errorOutsideCoverage")
              : t("roof.error")}
        </p>
      )}
    </StepShell>
  );
}

/** Side view of a house whose roof follows the chosen tilt, with panels and sun. */
function TiltIcon({ degrees }: { degrees: number }) {
  const d = Math.min(Math.max(degrees, 0), 60);
  const rise = 26 * Math.tan((d * Math.PI) / 180);
  const eaveY = 40;
  const ridgeY = eaveY - Math.max(rise, 2);
  const panel = (f: number) => [66 - 26 * f, eaveY - (eaveY - ridgeY) * f] as const;
  const [p1x, p1y] = panel(0.18);
  const [p2x, p2y] = panel(0.85);
  return (
    <svg viewBox="0 0 80 60" className="w-[4.5rem] shrink-0" aria-hidden="true">
      <circle cx="66" cy="13" r="9" fill="var(--accent)" opacity="0.3" />
      <circle cx="66" cy="13" r="5.5" fill="var(--accent)" />
      <line x1="4" y1="54" x2="76" y2="54" stroke="var(--border)" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="18" y={eaveY} width="44" height={54 - eaveY} rx="1.5" fill="var(--muted)" stroke="var(--foreground)" strokeWidth="2" />
      <rect x="35" y="45" width="10" height="9" rx="1" fill="var(--foreground)" opacity="0.75" />
      <polygon points={`12,${eaveY} 40,${ridgeY} 68,${eaveY}`} fill="var(--foreground)" stroke="var(--foreground)" strokeWidth="2" strokeLinejoin="round" />
      <line x1={p1x} y1={p1y - 1.5} x2={p2x} y2={p2y - 1.5} stroke="#2f4f86" strokeWidth="4" strokeLinecap="round" />
      <line x1={p1x} y1={p1y - 1.5} x2={p2x} y2={p2y - 1.5} stroke="#a8bde3" strokeWidth="0.8" strokeDasharray="3 2" />
      <path d={`M 58 ${eaveY} A 10 10 0 0 1 ${68 - 10 * Math.cos((d * Math.PI) / 180)} ${eaveY - 10 * Math.sin((d * Math.PI) / 180)}`} fill="none" stroke="var(--accent)" strokeWidth="2" />
    </svg>
  );
}
