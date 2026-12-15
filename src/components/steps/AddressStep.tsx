import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ClientOnly, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, CircleAlert, Loader2, MapPin, Minus, Plus, Search, Settings, Sun } from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import type L from "leaflet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { useAddressSearch } from "@/hooks/use-address-search";
import { useAppLocale } from "@/hooks/use-app-locale";
import { trackDetail, trackStepChoice } from "@/services/stats";
import { resolvePosition } from "@/services/geocoding-service";
import { useWizardStore } from "@/state/wizard-store";
import { getCurrencyCode, NEUTRAL_CURRENCY_CODE } from "@/config/countries";
import { haptic, isNativePlatform } from "@/services/native-service";
import { nativeGeocodingDiagnostic } from "@/services/native-geocoding";
import { ADDRESS_RESOLUTION_TIMEOUT_MS, withDeadline } from "@/lib/operation-deadline";

const MapPicker = lazy(() => import("@/components/MapPicker"));

interface AddressStepProps {
  totalSteps: number;
  onNext: () => void;
}

export function AddressStep({ totalSteps, onNext }: AddressStepProps) {
  const { t } = useTranslation();
  const { language } = useAppLocale();
  const navigate = useNavigate();
  const location = useWizardStore((s) => s.location);
  const setLocation = useWizardStore((s) => s.setLocation);

  const [query, setQuery] = useState(location?.address ?? "");
  const [debounced, setDebounced] = useState("");
  const [showResults, setShowResults] = useState(false);
const [map, setMap] = useState<L.Map | null>(null);
  const [mapBusy, setMapBusy] = useState(false);
  const [showAddressInfo, setShowAddressInfo] = useState(false);
  const [resolvingPosition, setResolvingPosition] = useState(false);
  const [positionError, setPositionError] = useState(false);
  const positionRequest = useRef(0);
  const retryPosition = useRef<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => () => { positionRequest.current += 1; }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 500);
    return () => clearTimeout(timer);
  }, [query]);

  // Skip searching for the already-resolved address (avoids a call on load).
  const searchQuery = debounced && debounced === location?.address ? "" : debounced;
  const { data: suggestions, isFetching, isError, error: searchError } = useAddressSearch(searchQuery, language);
  const nativeDiagnostic = isNativePlatform()
    ? nativeGeocodingDiagnostic(searchError)
    : null;

  useEffect(() => {
    if (nativeDiagnostic) console.error(`[Native geocoding] ${nativeDiagnostic}`);
  }, [nativeDiagnostic]);

  // Anonymous statistics: which kind of problem was shown, never the search text.
  const noResults = showResults && !isFetching && debounced.length >= 3 && suggestions?.length === 0;
  useEffect(() => { if (isError) trackDetail("error_shown", "address_search_failed", 1); }, [isError]);
  useEffect(() => { if (noResults) trackDetail("error_shown", "address_no_results", 1); }, [noResults]);
  useEffect(() => { if (positionError) trackDetail("error_shown", "position_unresolved", 1); }, [positionError]);

  const handlePositionChange = async (latitude: number, longitude: number) => {
    const request = ++positionRequest.current;
    retryPosition.current = { latitude, longitude };
    setResolvingPosition(true);
    setPositionError(false);
    setShowResults(false);
    try {
      const resolved = await withDeadline(
        () => resolvePosition(latitude, longitude, language),
        ADDRESS_RESOLUTION_TIMEOUT_MS,
      );
      if (request !== positionRequest.current) return;
      if (!resolved?.label || !resolved.countryCode) throw new Error("UNRESOLVED_POSITION");
      // Commit coordinates, address and country together, never mix old/new data.
      setLocation({
        address: resolved.label,
        latitude,
        longitude,
        countryCode: resolved.countryCode,
        region: resolved.region,
      });
      setQuery(resolved.label);
      retryPosition.current = null;
    } catch {
      if (request === positionRequest.current) setPositionError(true);
    } finally {
      if (request === positionRequest.current) setResolvingPosition(false);
    }
  };
  const confirmedLocation = Boolean(location && query === location.address && !resolvingPosition && !positionError);

  // Any country with a resolvable currency can continue: economics without
  // verified local defaults are entered by the user later in the wizard.
  // Only countries we cannot even resolve a currency for are blocked.
  const unsupportedMarket = Boolean(
    location?.countryCode &&
      getCurrencyCode(location.countryCode) === NEUTRAL_CURRENCY_CODE,
  );


  // Default view: Sweden overview until a position is chosen.
  const mapLatitude = location?.latitude ?? 62.0;
  const mapLongitude = location?.longitude ?? 15.0;
  const mapZoom = location ? 17 : 4;

return (
    <div className={`surface-sun relative flex min-h-dvh flex-col${mapBusy ? " map-busy" : ""}`}>
      {/* Map hero — fills the viewport so the map edge shows below the floating CTA */}
      <div className="relative min-h-dvh flex-1">
        {/* Full-bleed map backdrop */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <ClientOnly fallback={<div className="h-full w-full bg-muted" />}>
            <Suspense fallback={<div className="h-full w-full bg-muted" />}>
              <MapPicker
                latitude={mapLatitude}
                longitude={mapLongitude}
                zoom={mapZoom}
                showMarker={!!location}
                className="h-full w-full"
                hideZoomControl
                onMapReady={setMap}
                onInteractingChange={setMapBusy}
                onPositionChange={(lat, lon) => {
                  trackStepChoice(1, "address_map");
                  void handlePositionChange(lat, lon);
                }}
              />
            </Suspense>
          </ClientOnly>
        </div>

        {/* Soft scrim so the frosted UI stays legible over map labels */}
        <div className="pointer-events-none absolute inset-0 z-[5] bg-foreground/15" />

        {/* Center reticle: hints where the marker lands until a location is picked */}
        {!location ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <div className="relative flex flex-col items-center">
              <span
                data-map-anim
                className="absolute top-1/2 left-1/2 size-12 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-accent/25"
              />
              <MapPin
                fill="currentColor"
                strokeWidth={0}
                className="relative size-12 text-accent drop-shadow-lg"
              />
              <div className="mt-1 h-1 w-3 rounded-full bg-foreground/20 blur-[2px]" />
            </div>
          </div>
        ) : null}

        {/* Floating glass sheet: progress + search */}
        <div
          className="relative z-20 mx-auto w-full max-w-2xl px-5"
          style={{ paddingTop: "max(var(--safe-top-min), calc(0.25rem + env(safe-area-inset-top)))" }}
        >
          <div className="glass-primary rounded-[28px] p-4">
            <div className="mb-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex size-8 rotate-3 items-center justify-center rounded-xl bg-accent text-accent-foreground shadow-lg shadow-accent/40">
                  <Sun className="size-4" />
                </span>
                <div className="flex gap-1.5" aria-hidden>
                  {Array.from({ length: totalSteps }, (_, index) => (
                    <div
                      key={index}
                      className={
                        index === 0
                          ? "h-1.5 w-2.5 rounded-full bg-accent"
                          : "size-1.5 rounded-full bg-white/25"
                      }
                    />
                  ))}
                </div>
              </div>
              <LanguageSwitcher className="h-8 w-auto gap-2 rounded-full border border-brand-black/22 bg-surface-cream px-3 text-xs font-bold text-brand-black shadow-sm" />
            </div>

<div className="relative mb-4">
              <h1 className="text-[22px] leading-[1.1] font-bold text-white">{t("address.title")}</h1>
              <button
                type="button"
                onClick={() => setShowAddressInfo((open) => !open)}
                aria-label={t("address.infoLabel")}
                aria-expanded={showAddressInfo}
                className="absolute top-0 right-0 flex size-6 items-center justify-center rounded-full text-white/80 transition-colors hover:text-white"
              >
                <CircleAlert className="size-3.5" />
              </button>
            </div>
            {showAddressInfo ? (
              <p className="mb-4 rounded-xl border border-white/15 bg-white/10 p-2.5 text-[11px] leading-relaxed text-white/70">
                {t("address.info")}
              </p>
            ) : null}

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4.5 -translate-y-1/2 text-accent" />
              <Input
                value={query}
                onChange={(event) => {
                  positionRequest.current += 1;
                  retryPosition.current = null;
                  setResolvingPosition(false);
                  setPositionError(false);
                  setQuery(event.target.value);
                  setShowResults(true);
                }}
                placeholder={t("address.placeholder")}
                className="h-12 rounded-[18px] border-white/40 bg-white/10 pl-11 pr-10 text-[15px] font-medium text-foreground shadow-sm placeholder:text-muted-foreground focus:border-accent focus:ring-4 focus:ring-accent/30 focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/30"
                autoComplete="off"
              />
              {isFetching || resolvingPosition ? (
                <Loader2 className="absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
              ) : null}

              {showResults && suggestions && suggestions.length > 0 ? (
                <ul className="absolute inset-x-0 top-full z-30 mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
                  {suggestions.map((suggestion) => (
                    <li key={suggestion.id}>
                      <button
                        type="button"
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary"
                        onClick={() => {
                          positionRequest.current += 1;
                          retryPosition.current = null;
                          setResolvingPosition(false);
                          setPositionError(false);
                          void haptic("light");
                          trackStepChoice(1, "address_search");
                          setLocation({
                            address: suggestion.label,
                            latitude: suggestion.latitude,
                            longitude: suggestion.longitude,
                            countryCode: suggestion.countryCode,
                            region: suggestion.region,
                          });
                          setQuery(suggestion.label);
                          setShowResults(false);
                        }}
                      >
                        <MapPin className="mt-0.5 size-4 shrink-0 text-accent" />
                        <span className="text-sm">{suggestion.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {resolvingPosition ? <p role="status" className="mt-2 text-sm text-foreground">{t("address.searching")}</p> : null}
            {positionError ? (
              <div role="alert" className="mt-2 text-sm text-foreground">
                <p>{t("address.positionError")}</p>
                <Button variant="secondary" size="sm" className="mt-2" onClick={() => {
                  const position = retryPosition.current;
                  trackStepChoice(1, "address_gps");
                  if (position) void handlePositionChange(position.latitude, position.longitude);
                }}>{t("common.retry")}</Button>
              </div>
            ) : !confirmedLocation && query && !showResults ? (
              <p className="mt-2 text-sm text-foreground">{t("address.selectResult")}</p>
            ) : null}

            {isError ? (
              <div className="mt-2">
                <p className="text-sm font-semibold text-accent">{t("address.error")}</p>
                {nativeDiagnostic ? (
                  <p className="mt-1 font-mono text-[10px] text-white/70">
                    {nativeDiagnostic}
                  </p>
                ) : null}
              </div>
            ) : null}
            {showResults && !isFetching && debounced.length >= 3 && suggestions?.length === 0 ? (
              <p className="mt-2 text-sm text-white/70">{t("address.noResults")}</p>
            ) : null}
          </div>
        </div>

{/* Custom zoom controls pinned above the floating CTA */}
        {map ? (
          <div
            className="absolute right-4 z-20 flex flex-col gap-2 transition-[bottom] duration-200"
            style={{ bottom: `calc(${confirmedLocation ? "11rem" : "6.75rem"} + env(safe-area-inset-bottom))` }}
          >
            <button
              type="button"
              aria-label={t("address.zoomIn")}
              className="flex size-12 items-center justify-center rounded-2xl border border-primary/50 bg-primary text-primary-foreground shadow-lg shadow-primary/40 transition-transform active:scale-90"
              onClick={() => {
                void haptic("light");
                map.zoomIn();
              }}
            >
              <Plus className="size-5" />
            </button>
            <button
              type="button"
              aria-label={t("address.zoomOut")}
              className="flex size-12 items-center justify-center rounded-2xl border border-primary/50 bg-primary text-primary-foreground shadow-lg shadow-primary/40 transition-transform active:scale-90"
              onClick={() => {
                void haptic("light");
                map.zoomOut();
              }}
            >
              <Minus className="size-5" />
            </button>
          </div>
        ) : null}

        {/* Floating CTA over the map — the map's bottom edge stays visible below it */}
        <div
          className="absolute inset-x-0 z-20 px-5"
          style={{ bottom: "calc(1.5rem + env(safe-area-inset-bottom))" }}
        >
          {unsupportedMarket ? (
            <p className="mx-auto mb-4 w-full max-w-2xl rounded-2xl border border-border bg-card/90 p-3 text-center text-xs text-foreground">
              {t("address.marketUnsupported")}
            </p>
          ) : null}
          {confirmedLocation ? (
            <div className="mx-auto mb-3 flex w-full max-w-2xl items-center gap-3 rounded-2xl border border-border/80 bg-card/95 px-3 py-2.5 shadow-lg backdrop-blur-sm">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-yellow text-foreground">
                <MapPin className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  {t("address.selected")}
                </p>
                <p className="truncate text-sm font-semibold text-foreground">{location?.address}</p>
              </div>
            </div>
          ) : null}
          <div className="mx-auto flex w-full max-w-2xl items-center gap-3">
            <button
              type="button"
              aria-label={t("premium.title")}
              onClick={() => {
                void haptic("light");
                void navigate({ to: "/installningar" });
              }}
              className="flex size-14 shrink-0 items-center justify-center rounded-full border border-primary/50 bg-primary text-primary-foreground shadow-lg shadow-primary/40 transition-transform active:scale-90"
            >
              <Settings className="size-6" />
            </button>
            <Button
              type="button"
              aria-label={t("common.next")}
              disabled={!confirmedLocation || unsupportedMarket}
              onClick={() => {
                if (!confirmedLocation || unsupportedMarket) return;
                void haptic("medium");
                onNext();
              }}
className="h-auto flex-1 rounded-[24px] bg-primary py-4 text-base font-bold text-primary-foreground shadow-cta hover:bg-primary/90"
              size="lg"
            >
              {t("common.next")}
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}