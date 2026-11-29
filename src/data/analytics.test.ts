import { beforeEach, describe, expect, it, vi } from "vitest";
import { getConsent, setConsent, track } from "./analytics";

type W = Window & { dataLayer?: unknown[]; umami?: { track: ReturnType<typeof vi.fn> }; gtag?: ReturnType<typeof vi.fn> };
const w = window as W;

describe("analítica", () => {
  beforeEach(() => {
    localStorage.clear();
    w.dataLayer = [];
    w.umami = { track: vi.fn() };
    w.gtag = vi.fn();
  });

  it("Umami recibe siempre los eventos; Google Analytics solo con consentimiento", () => {
    track("signup");
    expect(w.umami!.track).toHaveBeenCalledWith("signup", {});
    expect(w.dataLayer).toEqual([]);

    setConsent("accepted");
    expect(w.gtag).toHaveBeenCalledWith("consent", "update", { analytics_storage: "granted" });
    track("login");
    expect(w.dataLayer).toEqual([{ event: "login" }]);
  });

  it("recuerda la elección y la puede cambiar", () => {
    expect(getConsent()).toBeNull();
    setConsent("rejected");
    expect(getConsent()).toBe("rejected");
    track("import_copy");
    expect(w.dataLayer).toEqual([]);
  });
});
