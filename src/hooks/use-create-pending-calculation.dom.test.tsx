// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCreatePendingCalculation } from "./use-create-pending-calculation";
import { OperationTimeoutError } from "@/lib/operation-deadline";
import { usePurchaseStore } from "@/state/purchase-store";

const mocks = vi.hoisted(() => ({ premium: vi.fn(), create: vi.fn(), claim: vi.fn(), save: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ i18n: { language: "sv" } }) }));
vi.mock("@/hooks/use-app-locale", () => ({ useAppLocale: () => ({ locale: "sv-SE" }) }));
vi.mock("@/hooks/use-calculation", () => ({ useCalculation: () => ({ result: { economics: { currency: "SEK" } }, hourlySettled: true }) }));
vi.mock("@/hooks/use-premium", () => ({ fetchFreshPremium: mocks.premium }));
vi.mock("@/services/purchase-service", () => ({ startPendingCalculation: mocks.create, claimRevision: mocks.claim }));
vi.mock("@/state/calculation-store", () => ({ useCalculationStore: (selector: (state: { save: typeof mocks.save }) => unknown) => selector({ save: mocks.save }) }));
vi.mock("@/lib/dev-unlock", () => ({ isDevUnlock: () => false }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  mocks.premium.mockResolvedValue(false);
  mocks.create.mockResolvedValue({ id: "new", accessToken: "new-token" });
  usePurchaseStore.setState({ deviceId: "test-device", active: null, pending: null, tokens: {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("bounded purchase preparation", () => {
  it("ends a stalled Premium check after 32 seconds without creating a receipt", async () => {
    mocks.premium.mockImplementation(() => new Promise(() => {}));
    const { result } = renderHook(useCreatePendingCalculation);
    const checked = expect(result.current()).rejects.toBeInstanceOf(OperationTimeoutError);
    await vi.advanceTimersByTimeAsync(32_000);
    await checked;
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("ignores a late receipt after timeout so a retry stays the active pending report", async () => {
    let release: (value: { id: string; accessToken: string }) => void = () => {};
    mocks.create.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    const { result } = renderHook(useCreatePendingCalculation);
    const checked = expect(result.current()).rejects.toBeInstanceOf(OperationTimeoutError);
    await vi.advanceTimersByTimeAsync(32_000);
    await checked;
    expect(mocks.save).not.toHaveBeenCalled();
    await expect(result.current()).resolves.toMatchObject({ ok: true, premiumActive: false });
    release({ id: "late", accessToken: "late-token" });
    await vi.advanceTimersByTimeAsync(0);
    expect(usePurchaseStore.getState().pending?.id).toBe("new");
    expect(mocks.save).toHaveBeenCalledOnce();
  });
  it("preserves an already paid reference when revision lookup stalls", async () => {
    const paid = { id: "paid", accessToken: "paid-token" };
    usePurchaseStore.setState({ active: paid, tokens: { paid: "paid-token" } });
    mocks.claim.mockImplementation(() => new Promise(() => {}));
    const { result } = renderHook(useCreatePendingCalculation);
    const checked = expect(result.current()).rejects.toBeInstanceOf(OperationTimeoutError);
    await vi.advanceTimersByTimeAsync(32_000);
    await checked;
    expect(usePurchaseStore.getState().active).toEqual(paid);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("keeps normal Premium preparation server-confirmed", async () => {
    mocks.premium.mockResolvedValue(true);
    const { result } = renderHook(useCreatePendingCalculation);
    await expect(result.current()).resolves.toMatchObject({ ok: true, premiumActive: true });
    expect(mocks.save).toHaveBeenCalledOnce();
    expect(usePurchaseStore.getState().pending?.id).toBe("new");
  });
});