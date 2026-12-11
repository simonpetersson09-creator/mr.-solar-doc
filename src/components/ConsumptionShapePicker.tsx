import { useTranslation } from "react-i18next";
import type { ConsumptionShape } from "@/lib/calc/consumption-shape";
import { getShapeWeights } from "@/lib/calc/consumption-shape";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const SHAPES: ConsumptionShape[] = ["even", "winter-heavy", "summer-heavy", "default"];

/** Tiny 12-bar sparkline that makes the difference between shapes obvious. */
function MiniShape({
  shape,
  active,
  marketDefaultWeights,
  latitude,
}: {
  shape: ConsumptionShape;
  active: boolean;
  marketDefaultWeights?: number[] | null | undefined;
  latitude?: number | null | undefined;
}) {
  const weights = getShapeWeights(shape, marketDefaultWeights, latitude);
  const max = Math.max(...weights, 0.0001);
  return (
    <div className="mt-1.5 block" aria-hidden="true">
    <div className="flex h-8 items-end gap-[2px]">
      {weights.map((w, index) => (
        <span
          key={index}
          className={cn(
            "flex-1 rounded-t-[2px] transition-colors",
            active ? "bg-accent" : "bg-primary/30",
          )}
          style={{ height: `${Math.max((w / max) * 100, 12)}%` }}
        />
      ))}
    </div>
    <div className="mt-0.5 flex justify-between text-[9px] tabular-nums opacity-60">
      <span>01</span><span>04</span><span>07</span><span>10</span><span>12</span>
    </div>
    </div>
  );
}

interface ConsumptionShapePickerProps {
  value: ConsumptionShape;
  onChange: (shape: ConsumptionShape) => void;
  marketDefaultWeights?: number[] | null | undefined;
  /** Site latitude — flips the seasonal shape south of the equator. */
  latitude?: number | null | undefined;
}

export function ConsumptionShapePicker({
  value,
  onChange,
  marketDefaultWeights,
  latitude,
}: ConsumptionShapePickerProps) {
  const { t } = useTranslation();

  return (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("consumption.shape.question")}>
      {SHAPES.map((shape) => {
        const active = value === shape;
        return (
          <Button
            key={shape}
            type="button"
            variant={active ? "default" : "secondary"}
            aria-pressed={active}
            onClick={() => onChange(shape)}
            className={cn(
              "block h-auto min-h-36 min-w-0 whitespace-normal rounded-2xl border px-3 py-3 text-left shadow-sm",
              active ? "border-primary" : "border-border bg-card text-card-foreground hover:bg-muted",
            )}
          >
              <span className="block min-h-9 text-[13px] font-bold leading-snug">
                {t(`consumption.shape.${shape}.title`)}
              </span>
              <span className="block min-h-8 text-[10px] font-normal leading-snug opacity-75">
                {t(`consumption.shape.${shape}.description`)}
              </span>
            <MiniShape
              shape={shape}
              active={active}
              marketDefaultWeights={marketDefaultWeights}
              latitude={latitude}
            />
          </Button>
        );
      })}
    </div>
  );
}