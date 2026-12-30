import { proceedAfterUnsentChoice } from "@/lib/new-mode/unsent-leave-flow";

describe("proceedAfterUnsentChoice", () => {
  it("cancel blocks leave", async () => {
    const fire = jest.fn().mockResolvedValue(true);
    await expect(proceedAfterUnsentChoice("cancel", fire)).resolves.toBe(false);
    expect(fire).not.toHaveBeenCalled();
  });

  it("skip allows leave without firing", async () => {
    const fire = jest.fn().mockResolvedValue(true);
    await expect(proceedAfterUnsentChoice("skip", fire)).resolves.toBe(true);
    expect(fire).not.toHaveBeenCalled();
  });

  it("send blocks leave when fire fails", async () => {
    const fire = jest.fn().mockResolvedValue(false);
    await expect(proceedAfterUnsentChoice("send", fire)).resolves.toBe(false);
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it("send allows leave when fire succeeds", async () => {
    const fire = jest.fn().mockResolvedValue(true);
    await expect(proceedAfterUnsentChoice("send", fire)).resolves.toBe(true);
  });
});