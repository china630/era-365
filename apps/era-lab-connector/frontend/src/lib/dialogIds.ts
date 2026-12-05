/** Dialog ids that must have DialogFrame content in App.tsx. */
export const OPEN_DIALOG_IDS = [
  'settings.general',
  'settings.era',
  'settings.pin',
  'settings.archive',
  'settings.idRule',
  'devices.portStatus',
  'devices.testConnection',
  'devices.restart',
  'devices.releaseMode',
  'devices.testmap',
  'help.shortcuts',
  'help.about',
  'queue',
  'audit',
  'eventLog',
  'packets',
  'pin',
] as const;

export type OpenDialogId = (typeof OPEN_DIALOG_IDS)[number];

export const OPEN_DIALOG_SET = new Set<string>(OPEN_DIALOG_IDS);

export function isOpenDialogId(id: string): id is OpenDialogId {
  return OPEN_DIALOG_SET.has(id);
}
