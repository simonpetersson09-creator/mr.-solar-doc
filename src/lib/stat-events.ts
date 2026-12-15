/**
 * Catalogue of anonymous usage events and the only detail codes each may carry.
 * Shared by the app (sender) and the public events route (validator), so a
 * value that is not listed here can never be stored. Never add free text,
 * entered values, addresses or amounts.
 */
export const STEP_TIME_BUCKETS = ["t_lt10s", "t_10_30s", "t_30_60s", "t_1_3m", "t_3m_plus"] as const;
export type StepTimeBucket = (typeof STEP_TIME_BUCKETS)[number];

export function stepTimeBucket(elapsedMs: number): StepTimeBucket {
  const seconds = elapsedMs / 1000;
  if (!(seconds >= 10)) return "t_lt10s";
  if (seconds < 30) return "t_10_30s";
  if (seconds < 60) return "t_30_60s";
  if (seconds < 180) return "t_1_3m";
  return "t_3m_plus";
}

/** Events without a detail code. */
export const PLAIN_USAGE_EVENTS = [
  "app_open", "wizard_start", "step_view", "calculate", "paywall_view",
  "purchase_tap_unlock", "purchase_tap_premium",
  "step_input", "result_view", "report_open", "history_open", "settings_language",
] as const;

/** Events that must carry exactly one of the listed detail codes. */
export const DETAIL_USAGE_EVENTS = {
  step_done: STEP_TIME_BUCKETS,
  step_back: STEP_TIME_BUCKETS,
  step_exit: STEP_TIME_BUCKETS,
  /** Paywall left without a completed purchase. */
  paywall_exit: STEP_TIME_BUCKETS,
  step_choice: [
    "address_search", "address_map", "address_gps",
    "consumption_annual", "consumption_monthly", "consumption_bill",
    "prices_open", "prices_edit", "finetune_open", "scenario_open",
  ],
  error_shown: [
    "address_search_failed", "address_no_results", "position_unresolved",
    "solar_over_sea", "solar_outside_coverage", "solar_data_failed",
    "bill_unreadable",
    "calculation_unavailable", "preparation_timeout", "preparation_failed",
    "report_export_failed", "price_unavailable",
  ],
  purchase_result: [
    "unlock_success", "unlock_cancelled", "unlock_failed", "unlock_unverified",
    "premium_success", "premium_cancelled", "premium_failed", "premium_unverified",
  ],
  settings_restore: ["restored", "nothing", "failed"],
} as const satisfies Record<string, readonly string[]>;

export type PlainUsageEvent = (typeof PLAIN_USAGE_EVENTS)[number];
export type DetailUsageEvent = keyof typeof DETAIL_USAGE_EVENTS;
export type UsageDetail<E extends DetailUsageEvent> = (typeof DETAIL_USAGE_EVENTS)[E][number];

/** Events that describe one wizard step and therefore require a step number. */
export const STEP_SCOPED_EVENTS: readonly string[] = ["step_done", "step_back", "step_exit", "step_input", "step_choice"];

export function isPlainUsageEvent(event: string): event is PlainUsageEvent {
  return (PLAIN_USAGE_EVENTS as readonly string[]).includes(event);
}

export function allowedDetails(event: string): readonly string[] | null {
  return Object.prototype.hasOwnProperty.call(DETAIL_USAGE_EVENTS, event)
    ? DETAIL_USAGE_EVENTS[event as DetailUsageEvent]
    : null;
}
