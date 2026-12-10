import { describe, expect, it } from "vitest";
import { sunRating } from "./sun-rating";

describe("sunRating", () => {
  it("rates by yield thresholds", () => {
    expect(sunRating(1250)).toBe("excellent");
    expect(sunRating(1100)).toBe("excellent");
    expect(sunRating(908)).toBe("veryGood");
    expect(sunRating(750)).toBe("good");
    expect(sunRating(600)).toBe("fair");
  });
});
