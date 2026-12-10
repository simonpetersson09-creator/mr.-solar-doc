export type SunRating = "excellent" | "veryGood" | "good" | "fair";

/** Plain-language rating of annual yield (kWh per kWp and year). */
export function sunRating(annualKwhPerKwp: number): SunRating {
  if (annualKwhPerKwp >= 1100) return "excellent";
  if (annualKwhPerKwp >= 900) return "veryGood";
  if (annualKwhPerKwp >= 700) return "good";
  return "fair";
}
