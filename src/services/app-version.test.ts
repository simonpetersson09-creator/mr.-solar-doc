import { expect, it, vi } from "vitest";
vi.mock("@/services/native-service", () => ({ getPlatform: () => "web" }));
import { formatAppVersion } from "./app-version";

it("reports version and build, and nothing for unexpected values", () => {
  expect(formatAppVersion({ version: "1.1", build: "3" })).toBe("1.1+3");
  expect(formatAppVersion({ version: "2.0.1", build: "" })).toBe("2.0.1");
  expect(formatAppVersion({ version: "1.0-beta", build: "3" })).toBeNull();
  expect(formatAppVersion({})).toBeNull();
});
