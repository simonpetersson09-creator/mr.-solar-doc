// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SimulatingOverlay } from "./SimulatingOverlay";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
afterEach(cleanup);

it("releases the screen after a failed calculation and allows a new attempt", () => {
  const view = render(<SimulatingOverlay active done={false} />);
  expect(screen.getByRole("status")).toBeTruthy();
  view.rerender(<SimulatingOverlay active={false} done={false} />);
  expect(screen.queryByRole("status")).toBeNull();
  view.rerender(<SimulatingOverlay active done={false} />);
  expect(screen.getByRole("status")).toBeTruthy();
});