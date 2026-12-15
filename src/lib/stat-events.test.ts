import { expect, it } from "vitest";
import { stepTimeBucket } from "./stat-events";

it("groups time on a step into coarse intervals", () => {
  expect(stepTimeBucket(0)).toBe("t_lt10s");
  expect(stepTimeBucket(9_999)).toBe("t_lt10s");
  expect(stepTimeBucket(10_000)).toBe("t_10_30s");
  expect(stepTimeBucket(30_000)).toBe("t_30_60s");
  expect(stepTimeBucket(60_000)).toBe("t_1_3m");
  expect(stepTimeBucket(180_000)).toBe("t_3m_plus");
  expect(stepTimeBucket(Number.NaN)).toBe("t_lt10s");
});
