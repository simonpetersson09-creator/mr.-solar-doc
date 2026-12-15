import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "lucide-react";
import { haptic } from "@/services/native-service";

export const Route = createFileRoute("/integritetspolicy")({
  head: () => ({
    meta: [
      { title: "Integritetspolicy — Mr. Solar Doc" },
      { name: "description", content: "Integritetspolicy för Mr. Solar Doc." },
      { property: "og:title", content: "Integritetspolicy — Mr. Solar Doc" },
      { property: "og:description", content: "Integritetspolicy för Mr. Solar Doc." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

const SV = [
  "Dina inmatade uppgifter (adress, tak, förbrukning och beräkningsinställningar) sparas lokalt på din enhet så att du kan fortsätta där du slutade.",
  "För att hämta solproduktionsdata och adressförslag skickas koordinater och adresssökningar till externa tjänster (PVGIS och geokodningstjänster). Ingen annan personlig information delas.",
  "Dokument du laddar upp för avläsning av förbrukning behandlas endast för att läsa av värdena och lagras inte permanent.",
  "Anonym användningsstatistik (vilken händelse som skett, land, språk, plattform, appversion, vilka steg och val du använt, ungefär hur lång tid ett steg tog och vilken typ av fel som visats – aldrig vad du skrivit in – kopplat till ett slumpat enhets-ID) sparas i högst 24 månader och raderas automatiskt därefter.",
  "En beräkning som påbörjats men aldrig betalats sparas i högst 12 månader och raderas sedan automatiskt. Köpta rapporter och köpkvitton sparas längre eftersom vi är skyldiga att bevara bokföringsunderlag.",
  "Allt som sparas på din enhet – sparade svar, historik och inställningar – ligger kvar tills du själv raderar appen eller använder \"Radera all min data\" i Inställningar. Den knappen raderar också dina uppgifter hos oss.",
  "Har du frågor om hur dina uppgifter hanteras är du välkommen att kontakta oss."
];

const EN = [
  "The details you enter (address, roof, consumption and calculation settings) are stored locally on your device so you can continue where you left off.",
  "To fetch solar production data and address suggestions, coordinates and address searches are sent to external services (PVGIS and geocoding services). No other personal information is shared.",
  "Documents you upload to read your consumption are processed only to read the values and are not stored permanently.",
  "Anonymous usage statistics (which event occurred, country, language, platform, app version, which steps and options you used, roughly how long a step took and which kind of error was shown – never what you typed – linked to a random device ID) are kept for at most 24 months and then deleted automatically.",
  "A calculation that was started but never paid for is kept for at most 12 months and then deleted automatically. Purchased reports and purchase receipts are kept longer because we are required to retain accounting records.",
  "Everything stored on your device \u2013 saved answers, history and settings \u2013 remains until you delete the app or use \"Delete all my data\" in Settings. That button also deletes your data on our side.",
  "If you have any questions about how your data is handled, you are welcome to contact us."
];

function PrivacyPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="surface-sun flex min-h-dvh flex-col">
      <main
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-5 pb-10"
        style={{ paddingTop: "calc(1rem + env(safe-area-inset-top))" }}
      >
        <header className="flex items-center gap-3">
          <button
            type="button"
            aria-label={t("common.back")}
            onClick={() => {
              void haptic("light");
              void navigate({ to: "/installningar" });
            }}
            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-primary/50 bg-primary text-primary-foreground shadow-lg shadow-primary/40 transition-transform active:scale-90"
          >
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="text-[22px] leading-[1.1] font-bold text-foreground">
            {t("settings.privacy")}
          </h1>
        </header>

        <div>
          <div className="flex flex-col gap-4 rounded-2xl bg-card p-5 text-sm leading-relaxed text-foreground shadow-sm">
            {(i18n.language.startsWith("sv") ? SV : EN).map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
