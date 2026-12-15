// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AssumptionsStep } from "./AssumptionsStep";
import { useWizardStore } from "@/state/wizard-store";
import { initialWizardState } from "@/state/wizard-initial-state";

vi.mock("@/services/stats", () => ({ trackEvent: vi.fn(), trackDetail: vi.fn(), trackStepChoice: vi.fn(), resetStepChoices: vi.fn() }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/hooks/use-app-locale", () => ({ useAppLocale: () => ({ locale: "sv-SE" }) }));
vi.mock("@/hooks/use-calculation", () => ({
  useCalculation: () => ({ result: null, outcome: null, market: { currency: "SEK" } }),
}));
vi.mock("@/services/native-service", () => ({ haptic: vi.fn() }));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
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
  it.each(["evening", "mixed", "daytime", "even"] as const)(
    "keeps %s as the calculation's selected profile",
    (profile) => {
      open();
      fireEvent.click(
        screen.getByRole("button", {
          name: `result.loadProfile.${profile}result.loadProfile.${profile}Help`,
        }),
      );
      expect(useWizardStore.getState().loadProfileClass).toBe(profile);
    },
  );

  it("returns a manual share to automatic estimation when choosing another profile", () => {
    useWizardStore.setState({ selfConsumptionShare: 0.75, selfConsumptionShareIsUserSet: true });
    open();
    fireEvent.click(
      screen.getByRole("button", {
        name: "result.loadProfile.daytimeresult.loadProfile.daytimeHelp",
      }),
    );
    expect(useWizardStore.getState().loadProfileClass).toBe("daytime");
    expect(useWizardStore.getState().selfConsumptionShareIsUserSet).toBe(false);
  });

  it("keeps automatic price assumptions when opening and closing the price section", () => {
    open();
    const prices = screen.getByRole("button", { name: /step5.prices/ });
    fireEvent.click(prices);
    fireEvent.click(prices);
    expect(useWizardStore.getState().selfConsumedValuePerKwh).toBeNull();
    expect(useWizardStore.getState().exportValuePerKwh).toBeNull();
  });

  it("commits personal prices only after the user chooses to edit and retains them after collapsing", () => {
    open();
    const prices = screen.getByRole("button", { name: /step5.prices/ });
    fireEvent.click(prices);
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "step5.edit" }));
    const buy = screen.getByLabelText("step5.buy (SEK/kWh)");
    const sell = screen.getByLabelText("step5.sell (SEK/kWh)");
    fireEvent.change(buy, { target: { value: "1,75" } });
    fireEvent.blur(buy);
    fireEvent.change(sell, { target: { value: "0,65" } });
    fireEvent.blur(sell);
    fireEvent.click(prices);
    fireEvent.click(prices);
    expect(useWizardStore.getState().selfConsumedValuePerKwh).toBe(1.75);
    expect(useWizardStore.getState().exportValuePerKwh).toBe(0.65);
  });

  it("does not reset existing custom assumptions when optional sections are toggled", () => {
    useWizardStore.setState({
      selfConsumptionShare: 0.75,
      selfConsumptionShareIsUserSet: true,
      priceScenario: "custom",
      customPriceChangePercent: -1.5,
    });
    open();
    for (const name of [/step5.fineTune/, /result.priceScenarioTitle/]) {
      const section = screen.getByRole("button", { name });
      fireEvent.click(section);
      fireEvent.click(section);
    }
    expect(useWizardStore.getState().selfConsumptionShare).toBe(0.75);
    expect(useWizardStore.getState().selfConsumptionShareIsUserSet).toBe(true);
    expect(useWizardStore.getState().priceScenario).toBe("custom");
    expect(useWizardStore.getState().customPriceChangePercent).toBe(-1.5);
  });
});
