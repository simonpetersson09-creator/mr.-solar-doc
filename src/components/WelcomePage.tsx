import { ArrowRight, BarChart3, Sun, Timer } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Fragment, type ReactNode } from "react";
import { haptic } from "@/services/native-service";
import { useStorePrices } from "@/hooks/use-store-prices";
import brandIcon from "@/assets/mr-solar-doc-icon.png";

/**
 * Renders a translated string where a `[[...]]`-wrapped fragment should be
 * underlined. Used for the "efter önskad återbetalningstid" phrase on point 3.
 */
function renderWithUnderline(text: string): ReactNode {
  const parts = text.split(/\[\[|\]\]/);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="underline decoration-2 underline-offset-2">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

interface WelcomePageProps {
  onStart: () => void;
}

interface PointDef {
  icon: LucideIcon;
  titleKey: string;
  bodyKey: string;
  /** Highlight as the core promise — distinct visual weight. */
  highlight?: boolean;
}

const POINTS: PointDef[] = [
  { icon: Sun, titleKey: "welcome.short1Title", bodyKey: "welcome.short1Body" },
  { icon: BarChart3, titleKey: "welcome.short2Title", bodyKey: "welcome.short2Body" },
  { icon: Timer, titleKey: "welcome.short3Title", bodyKey: "welcome.short3Body" },
];

/**
 * First-run onboarding screen. Full-bleed brand-yellow surface with dark ink
 * text. Point 3 (the payback-time promise) is elevated to a bordered card so
 * the app's differentiator reads within seconds. Layout is logical-direction
 * based (ps/pe, text-start) so it mirrors correctly in RTL.
 */
export function WelcomePage({ onStart }: WelcomePageProps) {
  const { t } = useTranslation();
  // Prices come from the App Store / Google Play, localised for the user's
  // storefront. On the web there is no store, so the line stays hidden.
  const store = useStorePrices();
  // Dev-preview fallback: the web preview has no store, so show the Swedish
  // storefront prices so the card is reviewable there. Never used in builds.
  const DEV = import.meta.env.DEV;
  const unlockPrice = store.unlock ?? (DEV ? "49 kr" : null);
  const premiumPrice = store.premium ?? (DEV ? "199 kr" : null);



  return (
    <div
      className="flex h-dvh max-h-dvh flex-col overflow-hidden bg-brand-yellow text-brand-black"
      style={{ backgroundImage: "var(--yellow-sheen)" }}
    >
      <main className="scrollbar-hidden mx-auto flex w-full max-w-md flex-1 flex-col overflow-y-auto overscroll-contain px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex justify-center pt-4">
          <img
            src={brandIcon}
            alt=""
            aria-hidden="true"
            className="w-16 select-none drop-shadow-sm sm:w-36"
            draggable={false}
          />
        </div>

        <section className="mt-4 text-center">
          <h1 className="font-display text-sm font-bold opacity-80 leading-tight tracking-tight">
            {t("welcome.title")}
          </h1>
          <p className="mx-auto mt-2 max-w-md font-display text-xl font-bold leading-tight">
            {t("welcome.promise")}
          </p>
          <p className="mt-1 text-xs font-medium opacity-70">{t("welcome.duration")}</p>
          <span className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full border border-brand-black/30 bg-brand-black/5 px-3 py-1 text-[11px] font-bold tracking-tight">
            <Sun className="size-3 shrink-0 opacity-70" strokeWidth={2} aria-hidden="true" />
            {t("welcome.capacityNote")}
          </span>
        </section>

        <ul className="mt-6 space-y-4">
          {POINTS.map(({ icon: Icon, titleKey, bodyKey, highlight }) => (
            <li
              key={titleKey}
              className={
                highlight
                  ? "rounded-2xl border-2 border-brand-black/80 bg-brand-black/5 p-4"
                  : "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 px-1 text-start"
              }
            >
              {highlight ? (
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 text-start">
                  <Icon className="mt-0.5 size-5 shrink-0 opacity-80" strokeWidth={1.75} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-tight">
                      {renderWithUnderline(t(titleKey))}
                    </p>
                    <p className="mt-1 text-xs font-medium leading-snug opacity-80">
                      {t(bodyKey)}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <Icon className="mt-0.5 size-5 shrink-0 opacity-80" strokeWidth={1.75} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-tight">
                      {t(titleKey)}
                    </p>
                    <p className="mt-0.5 text-xs font-medium leading-snug opacity-80">
                      {t(bodyKey)}
                    </p>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>

        <div className="min-h-6 flex-1" />

        {unlockPrice && premiumPrice && (
          <p className="text-center text-xs font-medium opacity-70">
            {t("welcome.priceLine", {
              unlock: unlockPrice,
              premium: t("paywall.premium.price", { price: premiumPrice }),
            })}
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            void haptic("light");
            onStart();
          }}
          className="mt-2 flex h-12 shrink-0 bg-brand-black text-brand-yellow w-full items-center justify-center gap-2 rounded-[24px] text-base font-bold shadow-cta transition-transform active:translate-y-px"
        >
          {t("welcome.cta")}
          <ArrowRight className="size-4 rtl:-scale-x-100" />
        </button>
        <p className="mt-2 text-center text-[11px] leading-snug opacity-60">
          {t("welcome.disclaimer")}
        </p>

      </main>
    </div>
  );
}
