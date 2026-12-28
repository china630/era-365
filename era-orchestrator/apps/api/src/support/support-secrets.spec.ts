import { SupportSecretReader } from "./support-secrets";

describe("SupportSecretReader gemini overrides", () => {
  const config = {
    values: new Map<string, unknown>(),
    async getJson(key: string) {
      return this.values.get(key) ?? null;
    },
  };
  const prisma = {
    eraManagedSecret: {
      async findUnique({ where }: { where: { name: string } }) {
        const rows: Record<string, { ciphertext: string }> = {
          SUPPORT_GEMINI_API_KEY: { ciphertext: "v1.placeholder" },
          "support.gemini.industry_hotel_pms.api_key": { ciphertext: "v1.placeholder" },
        };
        return rows[where.name] ?? null;
      },
    },
  };

  let reader: SupportSecretReader;

  beforeEach(() => {
    config.values.clear();
    reader = new SupportSecretReader(prisma as never, config as never);
    jest.spyOn(reader, "readManaged").mockImplementation(async (name: string) => {
      if (name === "SUPPORT_GEMINI_API_KEY") return "platform-key";
      if (name === "support.gemini.industry_hotel_pms.api_key") return "hotel-key";
      if (name === "custom-hotel-secret") return "alias-key";
      return "";
    });
    jest.spyOn(reader, "read").mockImplementation(async (name: string) => {
      if (name === "SUPPORT_GEMINI_API_KEY") return "platform-key";
      return "";
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("uses per-satellite chat model when configured", async () => {
    config.values.set("support.gemini.industry_hotel_pms.chat_model", "gemini-2.5-pro");
    const model = await reader.modelName("chat", "industry_hotel_pms");
    expect(model).toBe("gemini-2.5-pro");
  });

  it("falls back to platform chat model when override missing", async () => {
    config.values.set("support.gemini.chat_model", "gemini-2.5-flash");
    const model = await reader.modelName("chat", "industry_crm");
    expect(model).toBe("gemini-2.5-flash");
  });

  it("resolves api key from satellite managed secret name", async () => {
    const key = await reader.geminiApiKey("industry_hotel_pms");
    expect(key).toBe("hotel-key");
  });

  it("reads api_key_secret alias from SystemConfig", async () => {
    config.values.set(
      "support.gemini.industry_hotel_pms.api_key_secret",
      "custom-hotel-secret",
    );
    const key = await reader.geminiApiKey("industry_hotel_pms");
    expect(key).toBe("alias-key");
  });

  it("falls back to platform key when no override", async () => {
    const key = await reader.geminiApiKey("industry_crm");
    expect(key).toBe("platform-key");
  });
});