// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AssumptionsStep } from "./AssumptionsStep";
import { useWizardStore } from "@/state/wizard-store";
import { initialWizardState } from "@/state/wizard-initial-state";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/hooks/use-app-locale", () => ({ useAppLocale: () => ({ locale: "sv-SE" }) }));
vi.mock("@/hooks/use-calculation", () => ({ useCalculation: () => ({ result: null, outcome: null, market: { currency: "SEK" } }) }));
vi.mock("@/services/native-service", () => ({ haptic: vi.fn() }));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  useWizardStore.setState({ ...initialWizardState });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open() {
  render(<AssumptionsStep totalSteps={5} onBack={() => {}} onSubmit={() => {}} />);
}

describe("step 5 consumption choices", () => {
  it.each(["evening", "mixed", "daytime", "even"] as const)("keeps %s as the calculation's selected profile", (profile) => {
    open();
    fireEvent.click(screen.getByRole("button", { name: `result.loadProfile.${profile}result.loadProfile.${profile}Help` }));
    expect(useWizardStore.getState().loadProfileClass).toBe(profile);
  });

  it("returns a manual share to automatic estimation when choosing another profile", () => {
    useWizardStore.setState({ selfConsumptionShare: 0.75, selfConsumptionShareIsUserSet: true });
    open();
    fireEvent.click(screen.getByRole("button", { name: "result.loadProfile.daytimeresult.loadProfile.daytimeHelp" }));
    expect(useWizardStore.getState().loadProfileClass).toBe("daytime");
    expect(useWizardStore.getState().selfConsumptionShareIsUserSet).toBe(false);
  });
});