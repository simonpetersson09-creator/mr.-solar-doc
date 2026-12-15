// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { shareFile } from "./native-service";

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" },
}));

describe("preview file downloads", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("downloads a PDF inside the desktop Chromium preview iframe", async () => {
    vi.useFakeTimers();
    vi.spyOn(window, "self", "get").mockReturnValue({} as Window & typeof globalThis);
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Chrome/143.0 Safari/537.36");
    const createObjectURL = vi.fn(() => "blob:report");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    let savedName = "";
    let savedUrl = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      savedName = this.download;
      savedUrl = this.href;
    });
    const blob = new Blob(["%PDF-1.4\npreview report"], { type: "application/pdf" });

    await expect(shareFile({ blob, mimeType: "application/pdf", fileName: "rapport.pdf" }))
      .resolves.toEqual({ status: "downloaded" });
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(savedName).toBe("rapport.pdf");
    expect(savedUrl).toBe("blob:report");
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:report");
  });

  it("retains the PDF viewer fallback in Safari's preview iframe", async () => {
    vi.spyOn(window, "self", "get").mockReturnValue({} as Window & typeof globalThis);
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Version/18.0 Safari/605.1.15");
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click");
    const outcome = await shareFile({
      blob: new Blob(["%PDF-1.4"], { type: "application/pdf" }),
      mimeType: "application/pdf", fileName: "rapport.pdf",
    });
    expect(outcome.status).toBe("blocked");
    if (outcome.status !== "blocked") throw new Error("Missing Safari fallback");
    expect(outcome.url).toMatch(/^data:application\/pdf;base64,/);
    expect(click).not.toHaveBeenCalled();
  });

  it("opens the report in the phone's document viewer in the store app", async () => {
    vi.resetModules();
    const openDocumentFromLocalPath = vi.fn(async () => undefined);
    const share = vi.fn();
    vi.doMock("@capacitor/core", () => ({
      Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios" },
    }));
    vi.doMock("@capacitor/filesystem", () => ({
      Directory: { Cache: "CACHE" },
      Filesystem: { writeFile: vi.fn(async () => ({ uri: "file:///cache/rapport.pdf" })) },
    }));
    vi.doMock("@capacitor/file-viewer", () => ({ FileViewer: { openDocumentFromLocalPath } }));
    vi.doMock("@capacitor/share", () => ({ Share: { share } }));
    const native = await import("./native-service");
    const outcome = await native.shareFile({
      blob: new Blob(["%PDF-1.4"], { type: "application/pdf" }),
      mimeType: "application/pdf", fileName: "rapport.pdf",
    });
    expect(outcome).toEqual({ status: "opened" });
    expect(openDocumentFromLocalPath).toHaveBeenCalledWith({ path: "file:///cache/rapport.pdf" });
    expect(share).not.toHaveBeenCalled();
  });

  it("falls back to the Android share sheet when no viewer can open the report", async () => {
    vi.resetModules();
    const share = vi.fn(async () => undefined);
    vi.doMock("@capacitor/core", () => ({
      Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
    }));
    vi.doMock("@capacitor/filesystem", () => ({
      Directory: { Cache: "CACHE" },
      Filesystem: { writeFile: vi.fn(async () => ({ uri: "file:///cache/rapport.pdf" })) },
    }));
    vi.doMock("@capacitor/file-viewer", () => ({
      FileViewer: { openDocumentFromLocalPath: vi.fn(async () => { throw new Error("no viewer"); }) },
    }));
    vi.doMock("@capacitor/share", () => ({ Share: { share } }));
    const native = await import("./native-service");
    const outcome = await native.shareFile({
      blob: new Blob(["%PDF-1.4"], { type: "application/pdf" }),
      mimeType: "application/pdf", fileName: "rapport.pdf",
    });
    expect(outcome).toEqual({ status: "shared" });
    expect(share).toHaveBeenCalledWith({ files: ["file:///cache/rapport.pdf"] });
  });
});
