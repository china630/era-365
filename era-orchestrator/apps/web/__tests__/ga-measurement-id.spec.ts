import {
  DEFAULT_GA_MEASUREMENT_ID,
  resolveGaMeasurementId,
  shouldLoadMarketingGa,
} from "../lib/analytics/ga-measurement-id";

describe("resolveGaMeasurementId", () => {
  const original = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

  afterEach(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
    else process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = original;
  });

  it("uses the production default when the env var is unset", () => {
    delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
    expect(resolveGaMeasurementId({ nodeEnv: "production" })).toBe(DEFAULT_GA_MEASUREMENT_ID);
  });

  it("skips tracking when the env var is an empty string", () => {
    expect(resolveGaMeasurementId({ measurementId: "", nodeEnv: "production" })).toBeNull();
  });

  it("uses an explicit override", () => {
    expect(
      resolveGaMeasurementId({ measurementId: "G-TEST1234", nodeEnv: "development" }),
    ).toBe("G-TEST1234");
  });

  it("does not load the production default in development", () => {
    delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
    expect(resolveGaMeasurementId({ nodeEnv: "development" })).toBeNull();
  });

  it("rejects a malformed measurement id", () => {
    expect(
      resolveGaMeasurementId({ measurementId: "UA-123", nodeEnv: "production" }),
    ).toBeNull();
  });
});

describe("shouldLoadMarketingGa", () => {
  const original = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

  afterEach(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
    else process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = original;
  });

  it("loads on the public marketing hosts", () => {
    expect(shouldLoadMarketingGa("era-365.online")).toBe(true);
    expect(shouldLoadMarketingGa("www.era-365.online")).toBe(true);
  });

  it("does not load on the cabinet host", () => {
    expect(shouldLoadMarketingGa("app.era-365.online")).toBe(false);
  });

  it("loads on localhost only when an explicit measurement id is set", () => {
    delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
    expect(shouldLoadMarketingGa("localhost:3000")).toBe(false);
    expect(
      shouldLoadMarketingGa("127.0.0.1:3000", { measurementId: "G-TEST1234" }),
    ).toBe(true);
  });
});
