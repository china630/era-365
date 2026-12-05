/**
 * Menu i18n contract: every menu label key must exist in az and not render as the raw key.
 */
import az from '../i18n/az';
import { MENUS } from './menuConfig';

function walkLabelKeys(): string[] {
  const keys: string[] = [];
  for (const menu of MENUS) {
    keys.push(menu.titleKey);
    for (const item of menu.items) {
      if (item.separator) continue;
      keys.push(item.key);
      if (item.children) {
        for (const child of item.children) keys.push(child.key);
      }
    }
  }
  return keys;
}

function assertMenuI18nContract(): void {
  const missing: string[] = [];
  const raw: string[] = [];
  for (const key of walkLabelKeys()) {
    const azKey = key as keyof typeof az;
    if (!(azKey in az)) {
      missing.push(key);
      continue;
    }
    const value = az[azKey];
    if (typeof value !== 'string' || value === key || /^menu\.[a-z]/.test(value)) {
      raw.push(`${key} => ${String(value)}`);
    }
  }
  const parts: string[] = [];
  if (missing.length) parts.push(`missing az keys:\n${missing.join('\n')}`);
  if (raw.length) parts.push(`raw or invalid az values:\n${raw.join('\n')}`);
  if (parts.length) throw new Error(`menu i18n contract failed:\n${parts.join('\n\n')}`);
}

assertMenuI18nContract();