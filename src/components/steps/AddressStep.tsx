import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ClientOnly, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, Info, Loader2, MapPin, Minus, Plus, Search, Settings } from "lucide-react";
import type L from "leaflet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { useAddressSearch } from "@/hooks/use-address-search";
import { useAppLocale } from "@/hooks/use-app-locale";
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
                onPositionChange={(lat, lon) => void handlePositionChange(lat, lon)}
              />
            </Suspense>
          </ClientOnly>
        </div>

        {/* Soft scrim so the frosted UI stays legible over map labels */}
        <div className="pointer-events-none absolute inset-0 z-[5] bg-gradient-to-b from-background/45 via-transparent to-background/55" />

        {/* Center reticle: hints where the marker lands until a location is picked */}
        {!location ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <div className="relative flex flex-col items-center">
              <span
                data-map-anim
                className="absolute top-1/2 left-1/2 size-12 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-accent/25"
              />
              <span className="relative flex size-9 -rotate-45 items-center justify-center rounded-full rounded-bl-none border-2 border-brand-black bg-brand-yellow shadow-md">
                <span className="size-2.5 rounded-full bg-brand-black" />
              </span>
              <div className="mt-1.5 h-1 w-3 rounded-full bg-foreground/25 blur-[2px]" />
            </div>
          </div>
        ) : null}

        {/* Top frosted card: step progress, settings gear, title & search */}
        <div
          className="relative z-20 mx-auto w-full max-w-2xl px-4"
          style={{ paddingTop: "max(var(--safe-top-min), calc(0.25rem + env(safe-area-inset-top)))" }}
        >
          <div className="rounded-[22px] border border-border/80 bg-card/95 p-3.5 shadow-lg backdrop-blur-md">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="text-[11.5px] font-bold tracking-wide text-muted-foreground">
                  {t("steps.stepOf", { current: 1, total: totalSteps })}
                </span>
                <div className="flex items-center gap-1" aria-hidden>
                  {Array.from({ length: totalSteps }, (_, index) => (
                    <div
                      key={index}
                      className={
                        index === 0
                          ? "h-1 w-7 rounded-full border border-brand-black/20 bg-brand-yellow"
                          : "h-1 w-4 rounded-full bg-foreground/12"
                      }
                    />
                  ))}
                </div>
              </div>
              <button
                type="button"
                aria-label={t("premium.title")}
                onClick={() => {
                  void haptic("light");
                  void navigate({ to: "/installningar" });
                }}
                className="flex size-8.5 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-secondary text-foreground transition-transform active:scale-95"
              >
                <Settings className="size-4" />
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <h1 className="font-display text-[21px] leading-[1.1] font-extrabold tracking-tight text-foreground">
                {t("address.title")}
              </h1>
              <button
                type="button"
                onClick={() => setShowAddressInfo((open) => !open)}
                aria-label={t("address.infoLabel")}
                aria-expanded={showAddressInfo}
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:text-foreground"
              >
                <Info className="size-3.5" />
              </button>
            </div>
            {showAddressInfo ? (
              <p className="mt-2.5 rounded-xl border border-border bg-secondary/70 p-2.5 text-xs leading-relaxed text-muted-foreground">
                {t("address.info")}
              </p>
            ) : null}

            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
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
                className="h-11 rounded-[14px] border-border bg-card pl-10 pr-9 text-sm font-medium text-foreground shadow-2xs placeholder:text-muted-foreground focus:border-brand-yellow-cta focus:ring-4 focus:ring-brand-yellow/25 focus-visible:border-brand-yellow-cta focus-visible:ring-4 focus-visible:ring-brand-yellow/25"
                autoComplete="off"
              />
              {isFetching || resolvingPosition ? (
                <Loader2 className="absolute top-1/2 right-3.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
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
                        <MapPin className="mt-0.5 size-4 shrink-0 text-brand-yellow-pressed" />
                        <span className="text-sm">{suggestion.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {resolvingPosition ? (
              <p role="status" className="mt-2 text-xs font-medium text-muted-foreground">
                {t("address.searching")}
              </p>
            ) : null}
            {positionError ? (
              <div role="alert" className="mt-2 rounded-xl border border-destructive/25 bg-destructive/5 p-2.5 text-xs text-foreground">
                <p>{t("address.positionError")}</p>
                <Button variant="secondary" size="sm" className="mt-2" onClick={() => {
                  const position = retryPosition.current;
                  if (position) void handlePositionChange(position.latitude, position.longitude);
                }}>{t("common.retry")}</Button>
              </div>
            ) : null}

            {isError ? (
              <div className="mt-2">
                <p className="text-xs font-semibold text-destructive">{t("address.error")}</p>
                {nativeDiagnostic ? (
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                    {nativeDiagnostic}
                  </p>
                ) : null}
              </div>
            ) : null}
            {showResults && !isFetching && debounced.length >= 3 && suggestions?.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">{t("address.noResults")}</p>
            ) : null}
          </div>

          {!confirmedLocation && !showResults ? (
            <div className="mt-2.5 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/85 px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-md backdrop-blur-xs">
                <span className="size-1.5 rounded-full bg-brand-yellow" aria-hidden="true" />
                {t("address.mapHint")}
              </span>
            </div>
          ) : null}
        </div>

        {/* Clean light zoom controls pinned above the bottom sheet */}
        {map ? (
          <div
            className="absolute right-4 z-20 flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border/80 bg-card/95 shadow-md backdrop-blur-md"
            style={{ bottom: "calc(10.5rem + env(safe-area-inset-bottom))" }}
          >
            <button
              type="button"
              aria-label={t("address.zoomIn")}
              className="flex size-10 items-center justify-center text-foreground transition-colors hover:bg-secondary active:bg-secondary"
              onClick={() => {
                void haptic("light");
                map.zoomIn();
              }}
            >
              <Plus className="size-4.5" />
            </button>
            <button
              type="button"
              aria-label={t("address.zoomOut")}
              className="flex size-10 items-center justify-center text-foreground transition-colors hover:bg-secondary active:bg-secondary"
              onClick={() => {
                void haptic("light");
                map.zoomOut();
              }}
            >
              <Minus className="size-4.5" />
            </button>
          </div>
        ) : null}

        {/* Bottom sheet: selected location + dark primary CTA */}
        <div
          className="absolute inset-x-0 z-20 px-4"
          style={{ bottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
        >
          {unsupportedMarket ? (
            <p className="mx-auto mb-2.5 w-full max-w-2xl rounded-2xl border border-border bg-card/95 p-3 text-center text-xs text-foreground shadow-md">
              {t("address.marketUnsupported")}
            </p>
          ) : null}
          <div className="mx-auto w-full max-w-2xl rounded-[22px] border border-border/80 bg-card/95 p-3.5 shadow-xl backdrop-blur-md">
            <div className="flex items-center gap-3 pb-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-brand-yellow-cta/50 bg-brand-yellow/25 text-brand-black">
                <MapPin className="size-4.5" strokeWidth={2.1} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 text-start">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-muted-foreground">
                  {t("address.selected")}
                </p>
                <p className="truncate text-sm font-bold text-foreground">
                  {confirmedLocation
                    ? location?.address
                    : query && !showResults
                      ? t("address.selectResult")
                      : t("address.subtitle")}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label={t("common.next")}
              disabled={!confirmedLocation || unsupportedMarket}
              onClick={() => {
                if (!confirmedLocation || unsupportedMarket) return;
                void haptic("medium");
                onNext();
              }}
              className="font-display flex h-12 w-full items-center justify-center gap-2 rounded-[15px] bg-primary text-[15.5px] font-bold text-primary-foreground shadow-md transition-all active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>{t("common.next")}</span>
              <span className="inline-flex size-5.5 items-center justify-center rounded-full bg-brand-yellow text-brand-black">
                <ArrowRight className="size-3.5 rtl:-scale-x-100" strokeWidth={2.5} />
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}