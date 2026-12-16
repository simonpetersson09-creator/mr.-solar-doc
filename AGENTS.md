<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules

- Resolve map coordinates, label and country atomically; ignore superseded requests and require a matching confirmed address before advancing. Why: stale address metadata must never drive a new site's calculation.
- Bound purchase preparation with a deadline and check cancellation before local receipt writes; retries stay user-triggered. Why: network stalls must release the UI without late results overwriting a newer attempt.

- Purchases (unlock + Premium) are verified server-side only, never trusted from the client. Apple uses `src/lib/apple-iap.server.ts`, Google Play uses `src/lib/google-play.server.ts` (service-account secret `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, package `GOOGLE_PLAY_PACKAGE_NAME`). The store switch lives in `purchase-service.ts` (`route()` picks the Google action on Android); both stores share the same product ids in `src/config/purchase.ts` and the same receipt tables (`calculations.store`, `premium_subscriptions.google_purchase_token`).
- The native app talks to the paywall through the stable REST route `/api/public/purchase`, not server-function RPC ids, because RPC ids drift between bundled builds and the published backend.
- The Android `store`/token columns must keep their unique index on `premium_subscriptions.google_purchase_token` — the Premium upsert depends on it.

- US/CA busbar limit is computed in `resolvePvPowerLimit` from the panel the PV connects to (main breaker + busbar, optional user input), not the total service; unknown values are assumed (never for large three-phase services) and returned in `busbarBasis` so the result page and PDF show the same assumption via `src/lib/panel-assumption.ts`. Why: service and PV panel differ; assumptions must be visible.
- With real hourly data the inverter follows `loss-based-inverter.ts` (panels aim at consumption parity within the connection, never below the profile selection; smallest config with DC/AC <= 1.35 and <= 1 % modelled clipping; fewer units first); without hourly data the same panel target applies with DC/AC only and clipping unmodelled. Why: no hardware prices exist, so the choice is technical and must be explainable on screen and in the PDF.
- Keep process/classification thresholds separate from enforced AC limits in PV country rules; preserve connection and service constraints. Why: administrative categories must not silently shrink recommendations.

- Anonymous usage stats go to `app_events` via the REST route `/api/public/events` (`src/services/stats.ts`, fire-and-forget). Events and detail codes are a closed catalogue in `src/lib/stat-events.ts`; `app_events.detail` never holds entered values or free text, and stats calls only observe. Why: the native app needs a stable URL, and stats must never block or break the app.
- AdMob uses `admob-coordinator.ts` for serialized UMP, direct guarded native ATT after UMP, read-only automatic settings snapshots and explicit Premium-guarded UMP refresh/recovery, fail-closed authoritative Premium checks and cancellable launch eligibility (the UI-free UMP info update still runs every launch for confirmed free users, since UMP reports UNKNOWN until it has run in the session); `app-open-ad.ts` adapts native lifecycle/navigation and Settings form eligibility, and native Debug always selects demo units. Native snapshots also read persisted TCF purpose consents; `ad-consent-choices.ts` maps purposes independently only with obtained consent and valid bits, never as vendor consent or ad eligibility. Why: Settings must display saved choices without inferring acceptance or changing advertising behavior.
- Advertising entitlement uses a single-flight `ad-premium-resolver` with two sequential attempts, delay, failure cooldown and bounded caller waiting; timeouts retain the lock until underlying work settles. Retain only successful readiness and disable nested query retries in this caller. Preserve purchase-service initialization guards and never restart the ad coordinator after recovery. Why: transient failures must recover without parallel requests, retry loops or unknown-as-free authorization.
- AdMob 8.2.1 native safety changes are version-pinned in `patches/admob-8.2.1.json` and atomically applied by `scripts/patch-admob.mjs` before native sync/add and after installation; native caches use monotonic age and generation invalidation. Why: regenerated native projects must retain reviewed safety behavior without untracked dependency edits.
- Ad diagnostics are a bounded local, identifier-free event buffer in `ad-diagnostics.ts`; native opened and paid events are distinct from show attempts. Why: troubleshooting must not add personal tracking or misreport impressions.
- Central app-open telemetry observes each coordinator launch through `AdLaunchTelemetry`, sends only allowlisted native outcome events through the existing stats endpoint, and distinguishes opened, impression and unconfirmed show attempts; never send raw diagnostics or consent values. Why: missing-ad reasons must be measurable without changing advertising decisions or counting attempts as impressions.
- The standalone Settings `AdPrivacyButton` separates read, update and form failures; explicit refresh always reads a fresh native snapshot even if Premium verification fails, marks the skipped update as failed, and never bypasses Premium guards for UMP mutations or ads. Why: entitlement availability and update/form errors must not hide safely readable saved consent.
- Privacy diagnostics retain only bounded local step outcomes and sanitized native error codes, never raw errors or consent values; instrumentation rethrows original failures unchanged. Why: TestFlight failures must be identifiable without changing consent decisions or tracking users.
- The privacy diagnostic panel defaults to hidden and is available only in development or native-confirmed Debug builds; release builds (including TestFlight) and failed build checks keep it hidden. Why: ordinary store users must never see troubleshooting internals, and ad-unit selection must remain independent.
- iOS creation and sync commands run the privacy/localization patches; SKAdNetwork IDs are a checked-in Google list merged additively into Info.plist. Why: recreated native projects must restore configuration offline without removing custom IDs or touching Android.

- Paywall sizing reads only the pending receipt’s saved local snapshot; never recalculate it or use it to grant access. Why: the preview must match the report being purchased while verification remains authoritative.
- Supplemental paywall copy is registered from a typed all-language bundle in i18n. Why: compact purchase wording stays complete across supported languages without duplicating store-specific text.
- Browser PDF exports must attempt blob downloads in preview iframes except Safari, which retains the viewer fallback. Why: iframe embedding alone does not mean downloads are blocked.
- In the store app, `shareFile` first opens the file in the system document viewer (`@capacitor/file-viewer`, pinned to the major matching Capacitor core) and falls back to the share sheet. Why: users must be able to read the report at once, and the viewer already offers share/save.
- Consumption entry presentation is separate from the active calculation source; changing methods retains local annual/monthly drafts. Why: simplifying the screen must not discard entered values or reclassify saved consumption provenance.
- Step 5 disclosure state is local presentation only; never write calculation assumptions when opening sections. Register supplemental step-5 copy in a typed all-language bundle. Why: optional controls must preserve defaults and personal values across languages.

- The PDF sensitivity page reads `result.sensitivity`, built in `src/lib/calc/sensitivity.ts` from the same lifetime-projection parameters as the ordinary result; the PDF never recomputes it and skips the page when the field is absent. Why: base rows must equal the ordinary figures and reports saved earlier must render unchanged.
- Wide-screen web framing lives only in CSS under `html[data-web]` (set in `__root.tsx` when not native). Why: the store app must look unchanged.
