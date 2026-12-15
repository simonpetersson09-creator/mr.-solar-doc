import { isNativePlatform } from "@/services/native-service";
import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@/config/store-links";
import appStoreSv from "@/assets/app-store-sv.svg.asset.json";
import appStoreEn from "@/assets/app-store-en.svg.asset.json";
import googlePlaySv from "@/assets/google-play-sv.png.asset.json";
import googlePlayEn from "@/assets/google-play-en.png.asset.json";
import { useAppOpenAd } from "@/hooks/use-app-open-ad";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNativeShell } from "@/hooks/use-native-shell";
import { usePurchaseRecovery } from "@/hooks/use-purchase-recovery";
import { Toaster } from "@/components/ui/sonner";


import i18n, { applyInitialLanguage } from "../i18n";
import { isRtlLanguage, normaliseLanguage } from "../i18n/languages";
import { getRequestLanguage } from "../lib/language.functions";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { trackEvent } from "../services/stats";

/** English copy used for SSR and the first client render (i18n boots async). */
const NOT_FOUND_FALLBACK = {
  title: "Page not found",
  description: "The page you are looking for does not exist or has been moved.",
  home: "Go to start",
};

function NotFoundComponent() {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const copy = mounted
    ? {
        title: t("notFound.title"),
        description: t("notFound.description"),
        home: t("notFound.home"),
      }
    : NOT_FOUND_FALLBACK;
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <title>{`${copy.title} — Mr. Solar Doc`}</title>
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{copy.title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{copy.description}</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {copy.home}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // The server must render in the visitor's language, otherwise the client
  // swaps every string during hydration (React hydration mismatch + a visible
  // English flash on the first screen).
  loader: async () => {
    if (typeof document !== "undefined") {
      return { language: normaliseLanguage(i18n.language) };
    }
    const language = await getRequestLanguage();
    if (normaliseLanguage(i18n.language) !== language) await i18n.changeLanguage(language);
    return { language };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#FAF7EC" },
      { title: i18n.t("meta.home.title") },
      { name: "description", content: i18n.t("meta.home.description") },
      { name: "author", content: i18n.t("app.name") },
      { property: "og:site_name", content: i18n.t("app.name") },
      { property: "og:title", content: i18n.t("meta.home.title") },
      { property: "og:description", content: i18n.t("meta.home.ogDescription") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=Outfit:wght@500;600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/** useLayoutEffect on the client, no-op during SSR. */
const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

function RootShell({ children }: { children: ReactNode }) {
  // During hydration the shell must reproduce exactly what the server sent,
  // even when the client already knows a different saved language (no cookie
  // yet on a returning visitor). useDocumentLanguage updates it after mount.
  const language =
    typeof document !== "undefined"
      ? normaliseLanguage(document.documentElement.lang || i18n.language)
      : normaliseLanguage(i18n.language);
  return (
    <html
      lang={language}
      dir={isRtlLanguage(language) ? "rtl" : "ltr"}
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/** Runs inside the query provider so purchase recovery can use it. */
function PurchaseRecovery() {
  usePurchaseRecovery();
  return null;
}

/** Keeps <html lang> and text direction in sync with the chosen language. */
function useDocumentLanguage() {
  // Layout effect: the detected/saved language is applied after hydration but
  // before paint, so there is no mismatch and no visible language flicker.
  useIsomorphicLayoutEffect(() => {
    applyInitialLanguage();
  }, []);
  useEffect(() => {
    // Delay so persisted stores (country) have rehydrated.
    const t = window.setTimeout(() => trackEvent("app_open"), 1500);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    const apply = () => {
      const language = normaliseLanguage(i18n.language);
      document.documentElement.lang = language;
      document.documentElement.dir = isRtlLanguage(language) ? "rtl" : "ltr";
    };
    apply();
    i18n.on("languageChanged", apply);
    return () => i18n.off("languageChanged", apply);
  }, []);
}


/** Marks the browser (not the store app) so wide screens get the framed web layout. */
function useWebDesktopFrame() {
  useEffect(() => {
    if (!isNativePlatform()) document.documentElement.dataset["web"] = "1";
  }, []);
}

function WebDesktopAside() {
  const { t, i18n: active } = useTranslation();
  // Official store badges exist per language; Swedish and English are bundled.
  const swedish = active.language?.startsWith("sv") ?? false;
  return (
    <aside className="web-desktop-aside">
      <div className="web-desktop-intro" aria-hidden="true">
        <img src="/favicon.png" alt="" className="web-desktop-logo" />
        <p className="web-desktop-title">Mr. Solar Doc</p>
        <p className="web-desktop-sub">{t("welcome.headline")}</p>
      </div>
      <div className="web-desktop-stores">
        <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" className="web-desktop-store">
          <img src={swedish ? appStoreSv.url : appStoreEn.url} alt={swedish ? "Hämta i App Store" : "Download on the App Store"} width={120} height={40} />
        </a>
        <a href={GOOGLE_PLAY_URL} target="_blank" rel="noopener noreferrer" className="web-desktop-store">
          <img src={swedish ? googlePlaySv.url : googlePlayEn.url} alt={swedish ? "Ladda ned på Google Play" : "Get it on Google Play"} width={135} height={40} />
        </a>
      </div>
    </aside>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { language } = Route.useLoaderData();

  // Match the language the server rendered with *before* the tree renders, so
  // hydration compares identical text. Resources are bundled, so this resolves
  // synchronously.
  // Only on the very first (hydrating) render. Re-running this on later
  // renders forced the app back to the first language (English) whenever the
  // root re-rendered after the device/saved language had been applied.
  const hydratedLanguage = useRef(false);
  if (!hydratedLanguage.current) {
    hydratedLanguage.current = true;
    if (typeof document !== "undefined" && normaliseLanguage(i18n.language) !== language) {
      void i18n.changeLanguage(language);
    }
  }

  useNativeShell();
  useAppOpenAd(queryClient);
  useDocumentLanguage();
  useWebDesktopFrame();




  return (
    <QueryClientProvider client={queryClient}>
      <PurchaseRecovery />
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <div className="web-desktop-stage">
        <WebDesktopAside />
        <div className="web-desktop-frame">
          <Outlet />
        </div>
      </div>
      <Toaster
        position="top-center"
        offset={{ top: "calc(env(safe-area-inset-top) + 12px)" }}
        mobileOffset={{ top: "calc(env(safe-area-inset-top) + 12px)" }}
      />
    </QueryClientProvider>
  );
}

