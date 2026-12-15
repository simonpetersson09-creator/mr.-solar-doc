// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddressStep } from "./AddressStep";
import { useWizardStore } from "@/state/wizard-store";
import { initialWizardState } from "@/state/wizard-initial-state";

const mocks = vi.hoisted(() => ({ resolve: vi.fn(), suggestions: [] as Array<{ id: string; label: string; latitude: number; longitude: number; countryCode: string; region: string }> }));
vi.mock("@/services/stats", () => ({ trackEvent: vi.fn(), trackDetail: vi.fn(), trackStepChoice: vi.fn(), resetStepChoices: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ ClientOnly: ({ children }: { children: React.ReactNode }) => children, useNavigate: () => vi.fn() }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));
vi.mock("@/hooks/use-app-locale", () => ({ useAppLocale: () => ({ language: "sv" }) }));
vi.mock("@/hooks/use-address-search", () => ({ useAddressSearch: () => ({ data: mocks.suggestions, isFetching: false, isError: false }) }));
vi.mock("@/services/geocoding-service", () => ({ resolvePosition: mocks.resolve }));
vi.mock("@/services/native-service", () => ({ haptic: vi.fn(), isNativePlatform: () => false }));
vi.mock("@/services/native-geocoding", () => ({ nativeGeocodingDiagnostic: () => null }));
vi.mock("@/components/MapPicker", () => ({ default: ({ onPositionChange }: { onPositionChange: (lat: number, lon: number) => void }) => <><button onClick={() => onPositionChange(60, 16)}>map-one</button><button onClick={() => onPositionChange(61, 17)}>map-two</button></> }));

const original = { address: "Old address", latitude: 59, longitude: 15, countryCode: "SE", region: "Old region" };
const resolved = { id: "new", label: "New address", latitude: 60, longitude: 16, countryCode: "SE", region: "New region" };
function next() { return screen.getByRole("button", { name: "common.next" }) as HTMLButtonElement; }
async function open() {
  const onNext = vi.fn();
  render(<AddressStep totalSteps={5} onNext={onNext} />);
  await screen.findByRole("button", { name: "map-one" });
  return onNext;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.suggestions = [resolved];
  useWizardStore.setState({ ...initialWizardState, location: original });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("confirmed address", () => {
  it("blocks an edited address until a matching suggestion is selected", async () => {
    const onNext = await open();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "New" } });
    expect(next().disabled).toBe(true);
    fireEvent.click(next());
    expect(onNext).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "New address" }));
    expect(useWizardStore.getState().location).toEqual({ address: "New address", latitude: 60, longitude: 16, countryCode: "SE", region: "New region" });
    expect(next().disabled).toBe(false);
    fireEvent.click(next());
    expect(onNext).toHaveBeenCalledOnce();
  });
  it("never combines new map coordinates with an old address or country, and retries", async () => {
    mocks.resolve.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(resolved);
    await open();
    fireEvent.click(screen.getByRole("button", { name: "map-one" }));
    await screen.findByRole("alert");
    expect(useWizardStore.getState().location).toEqual(original);
    expect(next().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "common.retry" }));
    await waitFor(() => expect(next().disabled).toBe(false));
    expect(mocks.resolve).toHaveBeenLastCalledWith(60, 16, "sv");
    expect(useWizardStore.getState().location?.address).toBe("New address");
  });
  it("ignores an older map response that arrives after a newer selection", async () => {
    let release: (value: typeof resolved) => void = () => {};
    mocks.resolve.mockImplementationOnce(() => new Promise(resolve => { release = resolve; })).mockResolvedValueOnce({ ...resolved, label: "Latest", latitude: 61, longitude: 17 });
    await open();
    fireEvent.click(screen.getByRole("button", { name: "map-one" }));
    expect(next().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "map-two" }));
    await waitFor(() => expect(useWizardStore.getState().location?.address).toBe("Latest"));
    await act(async () => release(resolved));
    expect(useWizardStore.getState().location).toMatchObject({ address: "Latest", latitude: 61, longitude: 17 });
  });
  it("a pending map request cannot overwrite a search selection", async () => {
    let release: (value: typeof resolved) => void = () => {};
    mocks.resolve.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "map-two" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "New" } });
    fireEvent.click(screen.getByRole("button", { name: "New address" }));
    await act(async () => release({ ...resolved, label: "Stale" }));
    expect(useWizardStore.getState().location?.address).toBe("New address");
    expect(next().disabled).toBe(false);
  });
  it("releases a stalled map lookup after 15 seconds without enabling Next", async () => {
    mocks.resolve.mockImplementation(() => new Promise(() => {}));
    await open();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "map-one" }));
    await act(async () => vi.advanceTimersByTimeAsync(15_000));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(next().disabled).toBe(true);
    expect(useWizardStore.getState().location).toEqual(original);
  });
});