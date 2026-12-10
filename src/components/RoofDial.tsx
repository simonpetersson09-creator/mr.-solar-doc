import { useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { haptic } from "@/services/native-service";

interface RoofDialProps {
  /** Compass azimuth the panels face (0=N, clockwise). */
  value: number;
  onChange: (degrees: number) => void;
}

const S = 300;
const C = S / 2;
const RING = 122;

function angleFromEvent(event: React.PointerEvent, el: SVGSVGElement): number {
  const r = el.getBoundingClientRect();
  const x = event.clientX - r.left - r.width / 2;
  const y = event.clientY - r.top - r.height / 2;
  return Math.round((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
}

/** Top-down house that the user rotates so the panels face the roof's sunny side. */
export function RoofDial({ value, onChange }: RoofDialProps) {
  const { t } = useTranslation();
  const ref = useRef<SVGSVGElement | null>(null);
  const last = useRef(0);

  const update = useCallback(
    (event: React.PointerEvent) => {
      if (!ref.current) return;
      onChange(angleFromEvent(event, ref.current));
      const now = Date.now();
      if (now - last.current > 120) {
        last.current = now;
        void haptic("light");
      }
    },
    [onChange],
  );

  const rad = (value * Math.PI) / 180;
  const sunX = C + RING * Math.sin(rad);
  const sunY = C - RING * Math.cos(rad);
  const labels = [
    { l: t("roof.compass.n"), x: C, y: 30 },
    { l: t("roof.compass.e"), x: S - 26, y: C + 4 },
    { l: t("roof.compass.s"), x: C, y: S - 20 },
    { l: t("roof.compass.w"), x: 26, y: C + 4 },
  ];

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${S} ${S}`}
      className="mx-auto size-[min(70vw,17rem)] cursor-grab touch-none select-none active:cursor-grabbing"
      role="slider"
      aria-label={t("roof.manual")}
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={value}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) update(e);
      }}
    >
      <defs>
        <radialGradient id="roofdial-bg">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--card)" />
        </radialGradient>
        <linearGradient id="roofdial-pv" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f4f86" />
          <stop offset="0.55" stopColor="#1a2d55" />
          <stop offset="1" stopColor="#0f1c3a" />
        </linearGradient>
        <filter id="roofdial-sh" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="8" stdDeviation="8" floodOpacity="0.16" />
        </filter>
      </defs>
      <circle cx={C} cy={C} r={142} fill="var(--card)" filter="url(#roofdial-sh)" />
      <circle cx={C} cy={C} r={RING + 4} fill="url(#roofdial-bg)" />
      <circle cx={C} cy={C} r={RING} fill="none" stroke="var(--accent)" strokeOpacity="0.35" strokeWidth={2} strokeDasharray="2 6" />
      {labels.map((d) => (
        <text key={d.l} x={d.x} y={d.y} textAnchor="middle" className="fill-muted-foreground font-bold" fontSize="13">
          {d.l}
        </text>
      ))}
      {/* House: panels sit on the bottom half, i.e. face south when value = 180. */}
      <g transform={`rotate(${value - 180} ${C} ${C})`} filter="url(#roofdial-sh)">
        <rect x={C - 48} y={C - 52} width={96} height={104} rx={10} fill="var(--foreground)" opacity="0.9" />
        <line x1={C - 48} y1={C} x2={C + 48} y2={C} stroke="var(--card)" strokeOpacity="0.35" strokeWidth={2} />
        {[-41, -12.5, 16].map((dx) => (
          <g key={dx}>
            <rect x={C + dx} y={C + 6} width={25.5} height={40} rx={2.5} fill="#cfd6e0" />
            <rect x={C + dx + 1.5} y={C + 7.5} width={22.5} height={37} rx={1.5} fill="url(#roofdial-pv)" />
            {[1, 2].map((i) => (
              <line key={`v${i}`} x1={C + dx + 1.5 + i * 7.5} y1={C + 7.5} x2={C + dx + 1.5 + i * 7.5} y2={C + 44.5} stroke="#8fa8d4" strokeOpacity="0.45" strokeWidth={0.6} />
            ))}
            {[1, 2, 3, 4, 5].map((i) => (
              <line key={`h${i}`} x1={C + dx + 1.5} y1={C + 7.5 + i * 6.17} x2={C + dx + 24} y2={C + 7.5 + i * 6.17} stroke="#8fa8d4" strokeOpacity="0.45" strokeWidth={0.6} />
            ))}
            <polygon points={`${C + dx + 1.5},${C + 7.5} ${C + dx + 14},${C + 7.5} ${C + dx + 1.5},${C + 26}`} fill="#ffffff" opacity="0.14" />
          </g>
        ))}
      </g>
      {/* Sun handle on the ring. */}
      <circle cx={sunX} cy={sunY} r={26} fill="var(--accent)" opacity="0.28" />
      <circle cx={sunX} cy={sunY} r={17} fill="var(--accent)" stroke="var(--card)" strokeWidth={3} />
      <circle cx={sunX} cy={sunY} r={5} fill="var(--foreground)" />
    </svg>
  );
}
