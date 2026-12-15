import { ArrowRight, BarChart3, Clock, FileText, Globe2, Languages, Sun } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { haptic } from "@/services/native-service";
import { useStorePrices } from "@/hooks/use-store-prices";
import brandIcon from "@/assets/mr-solar-doc-icon.png";

interface WelcomePageProps {
  onStart: () => void;
}

interface PointDef {
  icon: LucideIcon;
  titleKey: string;
  bodyKey: string;
}

const POINTS: PointDef[] = [
  { icon: Sun, titleKey: "welcome.card1Title", bodyKey: "welcome.card1Body" },
  { icon: BarChart3, titleKey: "welcome.card2Title", bodyKey: "welcome.card2Body" },
  { icon: FileText, titleKey: "welcome.card3Title", bodyKey: "welcome.card3Body" },
];

const PREVIEW_BARS = [
  { height: 5, opacity: 0.4 },
  { height: 8, opacity: 0.55 },
  { height: 12, opacity: 0.75 },
  { height: 16, opacity: 1 },
  { height: 14, opacity: 0.85 },
  { height: 9, opacity: 0.6 },
  { height: 6, opacity: 0.45 },
];

/**
 * First-run onboarding screen. Warm daylight surface matching the rest of the
 * app, using brand yellow as the single focal accent on the report preview card
 * and a dark ink primary CTA. Layout uses logical directions for RTL support.
 */
export function WelcomePage({ onStart }: WelcomePageProps) {
  const { t, i18n: active } = useTranslation();
  const store = useStorePrices();
  // Example prices are Swedish kronor, so the dev preview shows them in Swedish only.
  const DEV = import.meta.env.DEV && (active.language?.startsWith("sv") ?? false);
  const unlockPrice = store.unlock ?? (DEV ? "49 kr" : null);
  const premiumPrice = store.premium ?? (DEV ? "199 kr" : null);
  const priceParts = [
    unlockPrice ? t("welcome.priceSummarySingle", { price: unlockPrice }) : null,
    premiumPrice ? t("welcome.priceSummaryPremium", { price: premiumPrice }) : null,
  ].filter(Boolean) as string[];

  return (
    <div className="surface-sun flex h-dvh max-h-dvh flex-col overflow-hidden text-foreground">
      <main className="scrollbar-hidden pt-safe pb-safe mx-auto flex w-full max-w-md flex-1 flex-col overflow-y-auto overscroll-contain px-5">
        <header className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-brand-black/10 bg-brand-yellow p-1 shadow-xs">
              <img
                src={brandIcon}
                alt=""
                aria-hidden="true"
                className="size-full select-none object-contain"
                draggable={false}
              />
            </div>
            <span className="font-display text-[15px] font-bold tracking-tight text-foreground">
              {t("welcome.title")}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card/85 px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground shadow-2xs">
            <Clock className="size-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
            {t("welcome.timeEstimate")}
          </span>
        </header>

        <section className="mt-3.5 text-center">
          <h1 className="font-display text-[1.6rem] font-extrabold leading-[1.1] tracking-tight text-foreground">
            {t("welcome.headline")}
          </h1>
        </section>

        <div className="flex flex-1 flex-col justify-center pt-4 pb-12">
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[10.5px] font-semibold text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Languages className="size-3.5 shrink-0" aria-hidden="true" />
            {t("welcome.coverageLanguages", { count: 29 })}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Globe2 className="size-3.5 shrink-0" aria-hidden="true" />
            {t("welcome.coverageGrid", { count: 43 })}
          </span>
        </div>

        <section
          aria-label={t("welcome.previewEyebrow")}
          className="glass-primary relative mt-3.5 overflow-hidden rounded-2xl p-3.5"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -end-8 size-32 rounded-full bg-surface-cream/35"
          />
          <p className="relative text-[10px] font-bold uppercase tracking-[0.08em] text-brand-black/65">
            {t("welcome.previewEyebrow")}
          </p>
          <div className="relative mt-2 grid grid-cols-[1.15fr_1fr] gap-2">
            <div className="rounded-xl border border-brand-black/10 bg-surface-cream/75 px-2.5 py-2 text-start">
              <p className="text-[11px] font-semibold text-brand-black/65">
                {t("welcome.previewMaxLabel")}
              </p>
              <p className="font-display mt-0.5 text-[1.2rem] font-extrabold leading-tight tracking-tight text-brand-black">
                {t("welcome.previewMaxValue")}
              </p>
              <p className="mt-0.5 text-[10.5px] font-medium text-brand-black/60">
                {t("welcome.previewMaxSub")}
              </p>
            </div>
            <div className="rounded-xl border border-brand-black/10 bg-surface-cream/75 px-2.5 py-2 text-start">
              <p className="text-[11px] font-semibold text-brand-black/65">
                {t("welcome.previewSizeLabel")}
              </p>
              <p className="font-display mt-0.5 text-[1.2rem] font-extrabold leading-tight tracking-tight text-brand-black">
                {t("welcome.previewSizeValue")}
              </p>
              <p className="mt-0.5 text-[10.5px] font-medium text-brand-black/60">
                {t("welcome.previewSizeSub")}
              </p>
            </div>
          </div>
          <div className="relative mt-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-brand-black/80">
            <span>{t("welcome.previewFoot")}</span>
            <div className="flex h-4 items-end gap-[3px]" aria-hidden="true">
              {PREVIEW_BARS.map((bar, i) => (
                <span
                  key={i}
                  className="w-1 rounded-xs bg-brand-black"
                  style={{ height: `${bar.height}px`, opacity: bar.opacity }}
                />
              ))}
            </div>
          </div>
        </section>

        <ul className="card-elevated mt-3 divide-y divide-border/70 px-3.5 py-0.5">
          {POINTS.map(({ icon: Icon, titleKey, bodyKey }) => (
            <li key={titleKey} className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-2.5 py-2.5 text-start">
              <span className="flex size-8 items-center justify-center rounded-lg border border-brand-yellow-cta/45 bg-brand-yellow/25 text-brand-black">
                <Icon className="size-4" strokeWidth={2} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-bold leading-tight text-foreground">{t(titleKey)}</p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">{t(bodyKey)}</p>
              </div>
            </li>
          ))}
        </ul>

        </div>

        <div className="pt-2">
          {priceParts.length > 0 && (
            <p className="mb-2 text-center text-[11.5px] font-semibold text-muted-foreground">
              {priceParts.join(" · ")}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              void haptic("light");
              onStart();
            }}
            className="font-display flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-[15px] font-bold tracking-tight text-primary-foreground shadow-lg transition-transform active:translate-y-px"
          >
            <span>{t("welcome.cta")}</span>
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-brand-yellow text-brand-black">
              <ArrowRight className="size-3 rtl:-scale-x-100" strokeWidth={2.5} />
            </span>
          </button>
          <p className="mt-1.5 text-center text-[10.5px] leading-snug text-muted-foreground/80">
            {t("welcome.disclaimer")}
          </p>
        </div>
      </main>
    </div>
  );
}
