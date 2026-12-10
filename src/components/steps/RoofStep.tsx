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
        <svg viewBox="0 0 76 54" className="w-16 shrink-0" aria-hidden="true">
          <line x1="4" y1="48" x2="72" y2="48" stroke="var(--border)" strokeWidth="3" strokeLinecap="round" />
          <polygon
            points={`8,48 38,${48 - 30 * Math.tan((Math.min(tiltDegrees ?? 30, 60) * Math.PI) / 180)} 68,48`}
            fill="var(--accent)"
            fillOpacity="0.35"
            stroke="var(--foreground)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between">
            <Label className="text-xs text-muted-foreground">{t("roof.tilt")}</Label>
            <label className="flex items-baseline gap-0.5">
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
                className="font-display w-14 [appearance:textfield] rounded-lg [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none border bg-muted/50 px-1.5 py-0.5 text-right text-xl font-extrabold tabular-nums outline-hidden focus:ring-2 focus:ring-accent"
              />
              <span className="font-display text-xl font-extrabold">°</span>
            </label>
          </div>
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
