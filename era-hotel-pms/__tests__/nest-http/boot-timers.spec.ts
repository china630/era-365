import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "../..");

function source(rel: string): string {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

describe("hotel boot timers (F9)", () => {
  it("starts the clinic lifecycle outbox from Nest and not from Next", () => {
    const nest = source("nest/main.ts");
    const nextBoot = source("instrumentation-node.ts");
    expect(nest).toContain("onSatelliteBoot");
    expect(nest).toContain("startClinicLifecycleOutbox");
    expect(nest).toContain("startInfotourAutoReleaseSchedule");
    expect(nest).toContain("startChannelAriDrainSchedule");
    expect(nest).toContain("startHotelWebhookDrainSchedule");
    expect(nextBoot).not.toContain("startClinicLifecycleOutbox");
    expect(nextBoot).not.toContain("startInfotourAutoReleaseSchedule");
    expect(nextBoot).not.toContain("startChannelAriDrainSchedule");
    expect(nextBoot).not.toContain("startHotelWebhookDrainSchedule");
    expect(nextBoot).toContain("onSatelliteBoot");
  });
});
