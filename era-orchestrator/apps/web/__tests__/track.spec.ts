import { track } from "../lib/analytics/track";

describe("track", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      // @ts-expect-error test cleanup for the node environment
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  it("sends events through gtag when GA4 is loaded", () => {
    const gtag = jest.fn();
    // @ts-expect-error node test shim
    globalThis.window = { gtag, dataLayer: [] };
    track("cta_trial_click", { location: "header" });
    expect(gtag).toHaveBeenCalledWith("event", "cta_trial_click", { location: "header" });
  });
});
