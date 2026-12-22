/** Credential schemas per providerId — kit owns validation; orch stores ciphertext blob. */

export type ProviderCredentialSchema = {
  providerId: string;
  fields: Array<{
    key: string;
    label: string;
    secret?: boolean;
    required?: boolean;
  }>;
};

export const FISCAL_PROVIDER_CREDENTIAL_SCHEMAS: ProviderCredentialSchema[] = [
  {
    providerId: "mock",
    fields: [],
  },
  {
    providerId: "omnitech",
    fields: [
      {
        key: "endpoint",
        label: "OmniCashier API v2 endpoint",
        required: true,
      },
      { key: "apiUsername", label: "API username", required: true },
      { key: "apiPassword", label: "API password", secret: true, required: true },
    ],
  },
  {
    providerId: "nbc",
    fields: [
      { key: "apiToken", label: "Bearer token", secret: true, required: false },
      { key: "endpoint", label: "HTTP endpoint", required: false },
    ],
  },
  {
    providerId: "cybernet",
    fields: [
      { key: "apiToken", label: "API token", secret: true, required: false },
      { key: "endpoint", label: "HTTP endpoint", required: false },
    ],
  },
];

export function credentialSchemaForProvider(
  providerId: string,
): ProviderCredentialSchema | undefined {
  return FISCAL_PROVIDER_CREDENTIAL_SCHEMAS.find(
    (s) => s.providerId === providerId.trim().toLowerCase(),
  );
}

export type FiscalCredentialIssue = {
  key: string;
  message: string;
};

/**
 * Validate device endpoint + secrets against the provider schema.
 * `endpoint` may live on the device row or inside the secrets blob.
 * Tax regime and bank-POS linkage are not credential fields.
 */
export function validateFiscalDeviceCredentials(input: {
  providerId: string;
  endpoint?: string | null;
  secrets?: Record<string, string> | null;
  /** When updating, omitted secrets keep the stored blob. */
  secretsOmitted?: boolean;
}): FiscalCredentialIssue[] {
  const schema = credentialSchemaForProvider(input.providerId);
  if (!schema) return [];
  const secrets = input.secrets ?? {};
  const endpoint =
    input.endpoint?.trim() || secrets.endpoint?.trim() || "";
  const issues: FiscalCredentialIssue[] = [];
  for (const field of schema.fields) {
    if (!field.required) continue;
    if (field.key === "endpoint") {
      if (!endpoint) {
        issues.push({ key: "endpoint", message: "endpoint is required" });
      }
      continue;
    }
    if (input.secretsOmitted) continue;
    const value = secrets[field.key]?.trim() ?? "";
    if (!value) {
      issues.push({
        key: field.key,
        message: `${field.key} is required`,
      });
    }
  }
  return issues;
}
