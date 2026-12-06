import { assignRawsToPanelSlots, type PanelInstanceSlot } from "@/domain/lab/lab-panel-instance";

describe("repeat panel instance assignment", () => {
  it("assigns oldest open instance before the repeat", () => {
    const slot1: PanelInstanceSlot = {
      orderItemId: "item-1",
      serviceCode: "CBC",
      requiredCodes: ["WBC"],
      resultByCode: new Map(),
      assignedRawByCode: new Map(),
    };
    const slot2: PanelInstanceSlot = {
      orderItemId: "item-2",
      serviceCode: "CBC",
      requiredCodes: ["WBC"],
      resultByCode: new Map(),
      assignedRawByCode: new Map(),
    };
    assignRawsToPanelSlots(
      [
        {
          id: "raw-a",
          analyteCode: "WBC",
          deviceCode: "WBC",
          distState: "AWAITING_SEND",
          supersededAt: null,
          valueRaw: "4",
          valueNorm: "4",
          unitRaw: null,
          labResultId: null,
          observedAt: new Date(),
          receivedAt: new Date(),
        },
      ],
      [slot1, slot2],
      [slot1, slot2],
    );
    expect(slot1.assignedRawByCode.get("WBC")?.id).toBe("raw-a");
    expect(slot2.assignedRawByCode.has("WBC")).toBe(false);
  });

  it("fills second instance after first has a result", () => {
    const slot1: PanelInstanceSlot = {
      orderItemId: "item-1",
      serviceCode: "CBC",
      requiredCodes: ["WBC"],
      resultByCode: new Map([["WBC", { id: "lr-1", value: "3", unit: null }]]),
      assignedRawByCode: new Map(),
    };
    const slot2: PanelInstanceSlot = {
      orderItemId: "item-2",
      serviceCode: "CBC",
      requiredCodes: ["WBC"],
      resultByCode: new Map(),
      assignedRawByCode: new Map(),
    };
    assignRawsToPanelSlots(
      [
        {
          id: "raw-b",
          analyteCode: "WBC",
          deviceCode: "WBC",
          distState: "AWAITING_SEND",
          supersededAt: null,
          valueRaw: "5",
          valueNorm: "5",
          unitRaw: null,
          labResultId: null,
          observedAt: new Date(),
          receivedAt: new Date(),
        },
      ],
      [slot1, slot2],
      [slot1, slot2],
    );
    expect(slot2.assignedRawByCode.get("WBC")?.valueRaw).toBe("5");
  });

  it("keeps ambiguous distState unassigned to instances", () => {
    const slot1: PanelInstanceSlot = {
      orderItemId: "item-1",
      serviceCode: "CBC",
      requiredCodes: ["WBC"],
      resultByCode: new Map(),
      assignedRawByCode: new Map(),
    };
    assignRawsToPanelSlots(
      [
        {
          id: "raw-d",
          analyteCode: "WBC",
          deviceCode: "WBC",
          distState: "AMBIGUOUS",
          supersededAt: null,
          valueRaw: "6",
          valueNorm: "6",
          unitRaw: null,
          labResultId: null,
          observedAt: new Date(),
          receivedAt: new Date(),
        },
      ],
      [slot1],
      [slot1],
    );
    expect(slot1.assignedRawByCode.size).toBe(0);
  });

  it("marks duplicate candidate slots as ambiguous when raw flagged", () => {
    const t = new Date("2026-12-06T10:00:00Z");
    const slot1: PanelInstanceSlot = {
      orderItemId: "item-1",
      serviceCode: "CBC",
      requiredCodes: ["WBC"],
      resultByCode: new Map(),
      assignedRawByCode: new Map(),
    };
    const slot2: PanelInstanceSlot = {
      orderItemId: "item-2",
      serviceCode: "CBC",
      requiredCodes: ["WBC"],
      resultByCode: new Map(),
      assignedRawByCode: new Map(),
    };
    const assigned = assignRawsToPanelSlots(
      [
        {
          id: "raw-c",
          analyteCode: "WBC",
          deviceCode: "WBC",
          distState: "AMBIGUOUS",
          supersededAt: null,
          valueRaw: "6",
          valueNorm: "6",
          unitRaw: null,
          labResultId: null,
          observedAt: t,
          receivedAt: t,
        },
      ],
      [slot1, slot2],
      [slot1, slot2],
    );
    const row = assigned.get("raw-c");
    expect(row?.ambiguous).toBe(true);
    expect(slot1.assignedRawByCode.size).toBe(0);
    expect(slot2.assignedRawByCode.size).toBe(0);
  });
});