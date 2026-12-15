import i18n from "i18next";
import { step5Translations } from "./step5";
import { resultDetailsTranslations } from "./result-details";
import { sensitivityTranslations } from "./sensitivity";
import { reportExtrasTranslations } from "./report-extras";
import { paywallDesignTranslations } from "./paywall-design";
import { inverterChoiceTranslations } from "./inverter-choice";
import { hourlyTranslations } from "./hourly";
import { hourlyProfileTranslations } from "./hourly-profiles";
import { androidStoreTranslations } from "./android-store";
import { adPrivacyErrors } from "./ad-privacy";
import { initReactI18next } from "react-i18next";
import { sv } from "./locales/sv";
import { en } from "./locales/en";
import { fi } from "./locales/fi";
import { da } from "./locales/da";
import { de } from "./locales/de";
import { cs } from "./locales/cs";
import { pl } from "./locales/pl";
import { sk } from "./locales/sk";
import { sl } from "./locales/sl";
import { et } from "./locales/et";
import { lv } from "./locales/lv";
import { lt } from "./locales/lt";
import { fr } from "./locales/fr";
import { it } from "./locales/it";
import { es } from "./locales/es";
import { pt } from "./locales/pt";
import { nl } from "./locales/nl";
import { no } from "./locales/no";
import { ro } from "./locales/ro";
import { el } from "./locales/el";
import { hu } from "./locales/hu";
import { hr } from "./locales/hr";
import { sr } from "./locales/sr";
import { bg } from "./locales/bg";
import { uk } from "./locales/uk";
import { tr } from "./locales/tr";
import { hi } from "./locales/hi";
import { id } from "./locales/id";
import { he } from "./locales/he";

import {
  FALLBACK_LANGUAGE,
  LANGUAGE_COOKIE,
  LANGUAGE_DEFAULT_REGION,
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
  normaliseLanguage,
  resolveLocale,
  type SupportedLanguage,
} from "./languages";
import { resolveInitialLanguage } from "@/services/settings-service";

export {
  SUPPORTED_LANGUAGES,
  FALLBACK_LANGUAGE,
  LANGUAGE_DEFAULT_REGION,
  isSupportedLanguage,
  normaliseLanguage,
  resolveLocale,
};
export type { SupportedLanguage };
export { LANGUAGE_NAMES } from "./languages";

/** Kept for compatibility: default formatting locale per language. */
export const LANGUAGE_LOCALE: Record<SupportedLanguage, string> = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((lang) => [lang, resolveLocale(lang)]),
) as Record<SupportedLanguage, string>;

const resources = {
  sv: { translation: sv },
  en: { translation: en },
  fi: { translation: fi },
  da: { translation: da },
  de: { translation: de },
  cs: { translation: cs },
  pl: { translation: pl },
  sk: { translation: sk },
  sl: { translation: sl },
  et: { translation: et },
  lv: { translation: lv },
  lt: { translation: lt },
  fr: { translation: fr },
  it: { translation: it },
  es: { translation: es },
  pt: { translation: pt },
  nl: { translation: nl },
  no: { translation: no },
  ro: { translation: ro },
  el: { translation: el },
  hu: { translation: hu },
  hr: { translation: hr },
  sr: { translation: sr },
  bg: { translation: bg },
  uk: { translation: uk },
  tr: { translation: tr },
  hi: { translation: hi },
  id: { translation: id },
  he: { translation: he },
};


if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    // Always boot in the fallback language so the server render and the first
    // client render are identical (no hydration mismatch). The real language
    // is applied synchronously before paint by applyInitialLanguage().
    lng: FALLBACK_LANGUAGE,
    // English is always the safety net when a translation is missing.
    fallbackLng: FALLBACK_LANGUAGE,
    supportedLngs: [...SUPPORTED_LANGUAGES],
    interpolation: { escapeValue: false },
    returnObjects: true,
  });
} else {
  for (const [language, bundle] of Object.entries(resources)) {
    i18n.addResourceBundle(language, "translation", bundle.translation, true, true);
  }
}

for (const [language, step5] of Object.entries(step5Translations)) {
  i18n.addResourceBundle(language, "translation", { step5 }, true, true);
}

for (const [language, reportExtras] of Object.entries(reportExtrasTranslations)) {
  i18n.addResourceBundle(language, "translation", { reportExtras }, true, true);
}

for (const [language, sensitivity] of Object.entries(sensitivityTranslations)) {
  i18n.addResourceBundle(language, "translation", { sensitivity }, true, true);
}

for (const [language, resultDetails] of Object.entries(resultDetailsTranslations)) {
  i18n.addResourceBundle(language, "translation", { resultDetails }, true, true);
}

for (const [language, fields] of Object.entries(inverterChoiceTranslations)) {
  i18n.addResourceBundle(language, "translation", { report: { fields } }, true, true);
}

for (const [language, paywallDesign] of Object.entries(paywallDesignTranslations)) {
  i18n.addResourceBundle(language, "translation", { paywallDesign }, true, true);
}

for (const [language, hourly] of Object.entries(hourlyTranslations)) {
  i18n.addResourceBundle(language, "translation", { hourly: { ...hourly, ...hourlyProfileTranslations[language] } }, true, true);
}

// Google Play wording for the Android app, kept apart from the App Store keys.
for (const [language, androidStore] of Object.entries(androidStoreTranslations)) {
  i18n.addResourceBundle(language, "translation", { androidStore }, true, true);
}
for (const [language, errors] of Object.entries(adPrivacyErrors)) {
  i18n.addResourceBundle(language, "translation", { settings: errors }, true, true);
}

/**
 * Mirrors the active language into a cookie so the *next* server render starts
 * in the same language. Without it the server always renders English and the
 * client swaps text during hydration, which React reports as a mismatch.
 */
export function persistLanguageCookie(language: string): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${LANGUAGE_COOKIE}=${encodeURIComponent(language)}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // Cookie storage is best-effort (native shell has no HTTP origin).
  }
}

if (typeof document !== "undefined") {
  i18n.on("languageChanged", (language: string) => persistLanguageCookie(language));
}

/**
 * Applies the resolved UI language (manual choice → device language →
 * English). Client-only: call it from a layout effect so the switch happens
 * before the browser paints and no language flicker is visible.
 */
export function applyInitialLanguage(): void {
  if (typeof window === "undefined") return;
  const language = resolveInitialLanguage();
  if (normaliseLanguage(i18n.language) !== language) {
    void i18n.changeLanguage(language);
  } else {
    persistLanguageCookie(language);
  }
}

export default i18n;
