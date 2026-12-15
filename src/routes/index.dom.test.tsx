// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "./index";
import { useWizardStore } from "@/state/wizard-store";
import { initialWizardState } from "@/state/wizard-initial-state";
import { amperageCapacity } from "@/config/connection-capacity";
import { OperationTimeoutError } from "@/lib/operation-deadline";

const mocks = vi.hoisted(() => ({ create: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), useNavigate: () => mocks.navigate }));
vi.mock("@/i18n", () => ({ default: { t: (key: string) => key } }));
vi.mock("@/services/stats", () => ({ trackEvent: vi.fn(), trackDetail: vi.fn(), trackStepChoice: vi.fn(), resetStepChoices: vi.fn() }));
vi.mock("@/hooks/use-create-pending-calculation", () => ({ useCreatePendingCalculation: () => mocks.create }));
vi.mock("@/services/purchase-service", () => ({ unlockCalculationWithPremium: vi.fn() }));
vi.mock("@/lib/dev-unlock", () => ({ isDevUnlock: () => false }));
vi.mock("@/components/steps/AddressStep", () => ({ AddressStep: () => null }));
vi.mock("@/components/steps/RoofStep", () => ({ RoofStep: () => null }));
vi.mock("@/components/steps/ConsumptionStep", () => ({ ConsumptionStep: () => null }));
vi.mock("@/components/steps/FuseStep", () => ({ FuseStep: () => null }));
vi.mock("@/components/WelcomePage", () => ({ WelcomePage: () => null }));
vi.mock("@/components/SimulatingOverlay", () => ({ SimulatingOverlay: ({ active }: { active: boolean }) => active ? <div role="status">waiting</div> : null }));
vi.mock("@/components/steps/AssumptionsStep", () => ({ AssumptionsStep: ({ onSubmit, preparationError }: { onSubmit: () => void; preparationError: string | null }) => <>{preparationError ? <p role="alert">{preparationError}</p> : null}<button onClick={onSubmit}>{preparationError ? "common.retry" : "Calculate"}</button></> }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  useWizardStore.setState({
    ...initialWizardState,
    hasStarted: true, currentStep: 5, tiltDegrees: 30, annualConsumptionKwh: 18000,
    location: { address: "Storgatan 1", latitude: 59, longitude: 18, countryCode: "SE", region: "Stockholm" },
    resource: { annualKwhPerKwp: 1000, monthlyKwhPerKwp: Array(12).fill(1000 / 12), orientation: "south", tiltDegrees: 30, orientationAssumed: false, tiltAssumed: false, dataSource: "PVGIS", calculationDate: "2026-12-10" },
    connectionCapacity: amperageCapacity(25, { serviceType: "three-phase", voltageV: 400, frequencyHz: 50 }),
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

function open() {
  const Component = Route.options.component;
  if (!Component) throw new Error("Missing wizard component");
  render(<Component />);
}

describe("purchase preparation recovery", () => {
  it.each([new Error("offline"), new OperationTimeoutError()])("shows a retry after failure, keeps answers, and continues to the paywall", async error => {
    mocks.create.mockRejectedValueOnce(error).mockResolvedValueOnce({ ok: true, reused: false, premiumActive: false, revisionsLeft: 0 });
    open();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Calculate" })));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(useWizardStore.getState().annualConsumptionKwh).toBe(18000);
    expect(useWizardStore.getState().location?.address).toBe("Storgatan 1");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "common.retry" })));
    await act(async () => vi.advanceTimersByTimeAsync(1680));
    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/betalning" });
  });
  it("does not launch duplicate preparations from repeated taps", async () => {
    mocks.create.mockImplementation(() => new Promise(() => {}));
    open();
    fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
    fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
    expect(mocks.create).toHaveBeenCalledOnce();
  });
});