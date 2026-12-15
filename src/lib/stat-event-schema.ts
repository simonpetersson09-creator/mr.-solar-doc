import { z } from "zod";
import { AD_LAUNCH_EVENTS } from "./ad-launch-events";
import { STEP_SCOPED_EVENTS, allowedDetails, isPlainUsageEvent } from "./stat-events";

export const eventSchema = z.object({
  deviceId: z.string().min(1).max(100),
  event: z.string().refine((event) =>
    isPlainUsageEvent(event) || allowedDetails(event) !== null || AD_LAUNCH_EVENTS.some((allowed) => allowed === event)),
  step: z.number().int().min(1).max(5).optional(),
  detail: z.string().max(40).optional(),
  appVersion: z.string().regex(/^[0-9]{1,4}(\.[0-9]{1,4}){0,3}(\+[0-9]{1,10})?$/).optional(),
  country: z.string().regex(/^[A-Z]{2}$/).optional(),
  platform: z.enum(["ios", "android", "web"]),
  language: z.string().max(20).optional(),
}).superRefine((value, ctx) => {
  if (value.event.startsWith("ad_open_") && (value.platform === "web" || value.step !== undefined)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Ad events must be native and contain no wizard step" });
  }
  // Detail is a closed code list per event: never free text or entered values.
  const details = allowedDetails(value.event);
  if (details ? !value.detail || !details.includes(value.detail) : value.detail !== undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Detail code not allowed for this event" });
  }
  if (value.appVersion !== undefined && value.platform === "web") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Only the installed app has a version" });
  }
  if (STEP_SCOPED_EVENTS.includes(value.event) && value.step === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Step events need a step" });
  }
});
