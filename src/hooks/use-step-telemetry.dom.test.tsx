// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useWizardStore } from "@/state/wizard-store";
import { initialWizardState } from "@/state/wizard-initial-state";

const stats = vi.hoisted(() => ({ trackEvent: vi.fn(), trackDetail: vi.fn(), resetStepChoices: vi.fn() }));
vi.mock("@/services/stats", () => stats);
import { useStepTelemetry } from "./use-step-telemetry";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
  useWizardStore.setState(initialWizardState);
  Object.values(stats).forEach((mock) => mock.mockClear());
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("reports nothing before the wizard has started", () => {
  renderHook(() => useStepTelemetry(1, false));
  expect(stats.trackEvent).not.toHaveBeenCalled();
});

it("reports a step as shown, and as filled in only once after the user types", () => {
  renderHook(() => useStepTelemetry(3, true));
  expect(stats.trackEvent).toHaveBeenCalledWith("step_view", 3);
  expect(stats.trackEvent).not.toHaveBeenCalledWith("step_input", 3);
  act(() => { document.body.dispatchEvent(new Event("input", { bubbles: true })); });
  act(() => { document.body.dispatchEvent(new Event("input", { bubbles: true })); });
  expect(stats.trackEvent.mock.calls.filter(([event]) => event === "step_input")).toEqual([["step_input", 3]]);
});

it("counts a tapped answer but not defaults written while the step opens", () => {
  renderHook(() => useStepTelemetry(4, true));
  act(() => { useWizardStore.setState({ mainFuseAmp: 20 }); });
  expect(stats.trackEvent).not.toHaveBeenCalledWith("step_input", 4);
  vi.advanceTimersByTime(600);
  act(() => { useWizardStore.setState({ gridVoltageV: 230 }); });
  expect(stats.trackEvent).not.toHaveBeenCalledWith("step_input", 4);
  act(() => { useWizardStore.setState({ mainFuseAmp: 25 }); });
  expect(stats.trackEvent).toHaveBeenCalledWith("step_input", 4);
});

it("reports Next and Back with the time spent in coarse intervals", () => {
  const { result } = renderHook(() => useStepTelemetry(2, true));
  vi.advanceTimersByTime(45_000);
  result.current("done");
  expect(stats.trackDetail).toHaveBeenCalledWith("step_done", "t_30_60s", 2);
  result.current("back");
  expect(stats.trackDetail).toHaveBeenCalledWith("step_back", "t_30_60s", 2);
});

it("reports leaving the app on a step once", () => {
  renderHook(() => useStepTelemetry(1, true));
  vi.advanceTimersByTime(5_000);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  expect(stats.trackDetail).toHaveBeenCalledTimes(1);
  expect(stats.trackDetail).toHaveBeenCalledWith("step_exit", "t_lt10s", 1);
});
