import {
  parseOrgFiscalSettings,
  resolveOrgFiscalSettings,
  type OrgFiscalSettings,
} from "@era/fiscal";

const byOrg = new Map<string, Required<OrgFiscalSettings>>();

export function hydrateFiscalSettingsFromSync(
  organizationId: string,
  raw: unknown,
): void {
  const parsed = parseOrgFiscalSettings(raw);
  byOrg.set(organizationId, resolveOrgFiscalSettings(parsed));
}

export function getOrgFiscalSettingsSynced(
  organizationId: string,
): Required<OrgFiscalSettings> {
  return byOrg.get(organizationId) ?? resolveOrgFiscalSettings(undefined);
}

export function resetFiscalSettingsSyncForTests(): void {
  byOrg.clear();
}