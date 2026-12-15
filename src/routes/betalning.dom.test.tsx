// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePurchaseStore } from "@/state/purchase-store";
import { useCalculationStore } from "@/state/calculation-store";
import { Route } from "./betalning";
const mocks = vi.hoisted(() => ({ navigate: vi.fn(), buy: vi.fn(), verify: vi.fn(), finish: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), useNavigate: () => mocks.navigate }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock("@/hooks/use-premium", () => ({ PREMIUM_QUERY_KEY: ["premium"], usePremium: () => ({ active: false }) }));
vi.mock("@/hooks/use-app-locale", () => ({ useAppLocale: () => ({ locale: "sv-SE" }) }));
vi.mock("@/lib/dev-unlock", () => ({ isDevUnlock: () => false }));
vi.mock("@/services/stats", () => ({ trackEvent: vi.fn(), trackDetail: vi.fn(), trackStepChoice: vi.fn(), resetStepChoices: vi.fn() }));
vi.mock("@/services/native-service", () => ({ haptic: vi.fn(), isAndroidApp: () => false }));
vi.mock("@/services/purchase-recovery", () => ({ drainPurchaseTransactions: vi.fn() }));
vi.mock("@/services/solar-report-service", () => ({ reportLanguage: () => "sv" }));
vi.mock("@/services/iap-service", () => ({ PurchaseError: class extends Error {}, describePurchaseError: () => "failed", purchaseUnlock: () => mocks.buy(), purchasePremium: vi.fn() }));
vi.mock("@/services/purchase-service", () => ({ verifyPurchase: (...args: unknown[]) => mocks.verify(...args), verifyPremium: vi.fn(), reportPurchaseOutcome: vi.fn(), unlockCalculationWithPremium: vi.fn() }));
vi.mock("@/hooks/use-store-prices", () => ({ useStorePrices: () => ({ available: true, unlock: "49 kr", premium: "199 kr", status: "ready", unlockStatus: "ready", premiumStatus: "ready", diagnostics: { supported: true }, canRetry: false }) }));
beforeEach(() => {
  vi.clearAllMocks();
  usePurchaseStore.setState({ pending: { id: "report-a", accessToken: "test-token" }, active: null, unclaimedUnlock: false });
  useCalculationStore.setState({ items: {} });
});
afterEach(cleanup);
function open() { const Component = Route.options.component; if (!Component) throw new Error("Missing paywall"); return render(<Component />); }
describe("paywall verified access", () => {
  it("opens the purchased report only after server verification returns paid", async () => {
    mocks.buy.mockResolvedValue({ transactionId: "store-transaction", purchaseToken: null, orderId: null, finish: mocks.finish });
    mocks.verify.mockResolvedValue({ status: "paid" });
    open();
    fireEvent.click(screen.getByRole("button", { name: /49 kr/ }));
    await vi.waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/resultat" }));
    expect(mocks.verify).toHaveBeenCalledWith({ data: { id: "report-a", accessToken: "test-token", transactionId: "store-transaction", purchaseToken: undefined, orderId: undefined } });
    expect(mocks.finish).toHaveBeenCalledOnce();
  });
  it("does not grant access when verification fails", async () => {
    mocks.buy.mockResolvedValue({ transactionId: "store-transaction", purchaseToken: null, orderId: null, finish: mocks.finish });
    mocks.verify.mockResolvedValue({ status: "failed" });
    open();
    fireEvent.click(screen.getByRole("button", { name: /49 kr/ }));
    await vi.waitFor(() => expect(mocks.verify).toHaveBeenCalledOnce());
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(usePurchaseStore.getState().active).toBeNull();
  });
  it("reports leaving the paywall without a purchase, with the time spent", async () => {
    const { trackDetail } = await import("@/services/stats");
    const view = open();
    view.unmount();
    expect(trackDetail).toHaveBeenCalledWith("paywall_exit", "t_lt10s");
  });
  it("reports a completed purchase and no paywall exit afterwards", async () => {
    const { trackDetail } = await import("@/services/stats");
    mocks.buy.mockResolvedValue({ transactionId: "store-transaction", purchaseToken: null, orderId: null, finish: mocks.finish });
    mocks.verify.mockResolvedValue({ status: "paid" });
    const view = open();
    fireEvent.click(screen.getByRole("button", { name: /49 kr/ }));
    await vi.waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/resultat" }));
    view.unmount();
    expect(trackDetail).toHaveBeenCalledWith("purchase_result", "unlock_success");
    expect(trackDetail).not.toHaveBeenCalledWith("paywall_exit", expect.anything());
  });
  it("reports a failed verification as a failed purchase", async () => {
    const { trackDetail } = await import("@/services/stats");
    mocks.buy.mockResolvedValue({ transactionId: "store-transaction", purchaseToken: null, orderId: null, finish: mocks.finish });
    mocks.verify.mockResolvedValue({ status: "failed" });
    open();
    fireEvent.click(screen.getByRole("button", { name: /49 kr/ }));
    await vi.waitFor(() => expect(trackDetail).toHaveBeenCalledWith("purchase_result", "unlock_failed"));
  });
});
