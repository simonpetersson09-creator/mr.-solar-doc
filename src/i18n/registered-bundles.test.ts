import { describe, expect, it } from "vitest";
import i18n from "./index";
import { SUPPORTED_LANGUAGES } from "./languages";

function strings(value: unknown, path = ""): Record<string, string> {
  if (typeof value === "string") return { [path]: value };
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]) =>
      Object.entries(strings(entry, path ? `${path}.${key}` : key)),
    ),
  );
}

const english = strings(i18n.getResourceBundle("en", "translation"));
const placeholders = (value: string) =>
  [...value.matchAll(/\{\{([^}]+)\}\}/g)].map((match) => match[1]).sort();

describe("registered translation bundles including supplemental copy and arrays", () => {
  it.each(SUPPORTED_LANGUAGES)("%s registers all English entries without relying on fallback", (language) => {
    const translated = strings(i18n.getResourceBundle(language, "translation"));
    const missing = Object.keys(english).filter((key) => !translated[key]?.trim());
    expect(missing).toEqual([]);
    expect(Object.keys(english).some((key) => key.startsWith("paywallDesign."))).toBe(true);
    expect(Object.keys(english).some((key) => key.startsWith("report.faqItems.0."))).toBe(true);
  });

  it.each(SUPPORTED_LANGUAGES)("%s preserves interpolation values in every registered entry", (language) => {
    const translated = strings(i18n.getResourceBundle(language, "translation"));
    for (const [key, value] of Object.entries(english)) {
      expect(placeholders(translated[key] ?? ""), key).toEqual(placeholders(value));
    }
  });
});