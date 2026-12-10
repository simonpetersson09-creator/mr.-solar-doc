import { createFileRoute, useNavigate } from "@tanstack/react-router";
import i18n from "@/i18n";
import { WelcomePage } from "@/components/WelcomePage";
import { trackEvent } from "@/services/stats";
import { useWizardStore } from "@/state/wizard-store";

export const Route = createFileRoute("/valkommen")({
  head: () => ({
    meta: [
      { title: `${i18n.t("welcome.title")} — Mr. Solar Doc` },
      { name: "description", content: i18n.t("welcome.subtitle") },
      { property: "og:title", content: `${i18n.t("welcome.title")} — Mr. Solar Doc` },
      { property: "og:description", content: i18n.t("welcome.subtitle") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WelcomeRoutePage,
});

function WelcomeRoutePage() {
  const navigate = useNavigate();
  const setStarted = useWizardStore((s) => s.setStarted);

  return (
    <WelcomePage
      onStart={() => {
        trackEvent("wizard_start");
        setStarted(true);
        void navigate({ to: "/" });
      }}
    />
  );
}