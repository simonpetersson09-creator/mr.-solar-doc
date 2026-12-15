import { expect, it } from "vitest";
import { eventSchema } from "./stat-event-schema";
import { AD_LAUNCH_EVENTS } from "./ad-launch-events";
const base = { deviceId: "test-device", platform: "ios" };
it.each(AD_LAUNCH_EVENTS)("accepts native event %s on both platforms", (event) => {
  for (const platform of ["ios", "android"]) expect(eventSchema.safeParse({ ...base, platform, event }).success).toBe(true);
});
it("rejects web ad statistics", () => {
  expect(eventSchema.safeParse({ ...base, platform: "web", event: "ad_open_shown" }).success).toBe(false);
});
it("rejects arbitrary diagnostic values and step data on ad events", () => {
  expect(eventSchema.safeParse({ ...base, event: "ad_open_skipped_raw_error" }).success).toBe(false);
  expect(eventSchema.safeParse({ ...base, event: "ad_open_shown", step: 3 }).success).toBe(false);
});
it("strips consent data from incoming records while preserving old usage events", () => {
  const parsed = eventSchema.parse({ ...base, event: "step_view", step: 3, purposeConsents: "1001" });
  expect(parsed).toEqual({ ...base, event: "step_view", step: 3 });
});
it("accepts step progress with a time bucket and requires the step", () => {
  expect(eventSchema.safeParse({ ...base, event: "step_done", step: 2, detail: "t_10_30s" }).success).toBe(true);
  expect(eventSchema.safeParse({ ...base, event: "step_done", detail: "t_10_30s" }).success).toBe(false);
  expect(eventSchema.safeParse({ ...base, event: "step_done", step: 2 }).success).toBe(false);
});
it("stores only listed detail codes, never typed values", () => {
  expect(eventSchema.safeParse({ ...base, event: "error_shown", step: 1, detail: "address_no_results" }).success).toBe(true);
  expect(eventSchema.safeParse({ ...base, event: "error_shown", step: 1, detail: "Storgatan 1" }).success).toBe(false);
  expect(eventSchema.safeParse({ ...base, event: "step_choice", step: 3, detail: "15000" }).success).toBe(false);
  expect(eventSchema.safeParse({ ...base, event: "step_input", step: 3, detail: "consumption_annual" }).success).toBe(false);
  expect(eventSchema.safeParse({ ...base, event: "purchase_result", detail: "unlock_cancelled" }).success).toBe(true);
  expect(eventSchema.safeParse({ ...base, event: "purchase_result", detail: "step_done" }).success).toBe(false);
});
it("accepts an app version only from the installed app and only as a version number", () => {
  expect(eventSchema.safeParse({ ...base, event: "app_open", appVersion: "1.1+3" }).success).toBe(true);
  expect(eventSchema.safeParse({ ...base, event: "app_open", appVersion: "1.1 Simons iPhone" }).success).toBe(false);
  expect(eventSchema.safeParse({ ...base, platform: "web", event: "app_open", appVersion: "1.1" }).success).toBe(false);
});
it("accepts leaving the paywall with a time bucket and a missing store price", () => {
  expect(eventSchema.safeParse({ ...base, event: "paywall_exit", detail: "t_30_60s" }).success).toBe(true);
  expect(eventSchema.safeParse({ ...base, event: "paywall_exit" }).success).toBe(false);
  expect(eventSchema.safeParse({ ...base, event: "error_shown", detail: "price_unavailable" }).success).toBe(true);
});
