/**
 * USB HID keyboard-wedge parser for ISO 7811 MSR tracks and RFID UIDs.
 * Layout-independent: prefer KeyboardEvent.code, then RU/AZ → EN fallback.
 * Never log the raw payload from callers.
 */

export type AccessCardKind = "msr" | "rfid";

export type AccessCardParse =
  | { ok: true; kind: AccessCardKind; canonical: string; tail: string }
  | { ok: false; reason: "empty" | "manual" | "invalid" };

const RFID_RE = /^[0-9A-F]{6,20}$/;
const ACCOUNT_RE = /^[0-9]{8,19}$/;

/** Physical key → [unshifted, shifted] US QWERTY. */
const CODE_CHARS: Record<string, readonly [string, string]> = {
  Digit0: ["0", ")"],
  Digit1: ["1", "!"],
  Digit2: ["2", "@"],
  Digit3: ["3", "#"],
  Digit4: ["4", "$"],
  Digit5: ["5", "%"],
  Digit6: ["6", "^"],
  Digit7: ["7", "&"],
  Digit8: ["8", "*"],
  Digit9: ["9", "("],
  Numpad0: ["0", "0"],
  Numpad1: ["1", "1"],
  Numpad2: ["2", "2"],
  Numpad3: ["3", "3"],
  Numpad4: ["4", "4"],
  Numpad5: ["5", "5"],
  Numpad6: ["6", "6"],
  Numpad7: ["7", "7"],
  Numpad8: ["8", "8"],
  Numpad9: ["9", "9"],
  KeyA: ["a", "A"],
  KeyB: ["b", "B"],
  KeyC: ["c", "C"],
  KeyD: ["d", "D"],
  KeyE: ["e", "E"],
  KeyF: ["f", "F"],
  KeyG: ["g", "G"],
  KeyH: ["h", "H"],
  KeyI: ["i", "I"],
  KeyJ: ["j", "J"],
  KeyK: ["k", "K"],
  KeyL: ["l", "L"],
  KeyM: ["m", "M"],
  KeyN: ["n", "N"],
  KeyO: ["o", "O"],
  KeyP: ["p", "P"],
  KeyQ: ["q", "Q"],
  KeyR: ["r", "R"],
  KeyS: ["s", "S"],
  KeyT: ["t", "T"],
  KeyU: ["u", "U"],
  KeyV: ["v", "V"],
  KeyW: ["w", "W"],
  KeyX: ["x", "X"],
  KeyY: ["y", "Y"],
  KeyZ: ["z", "Z"],
  Semicolon: [";", ":"],
  Equal: ["=", "+"],
  Slash: ["/", "?"],
  Minus: ["-", "_"],
  Period: [".", ">"],
  Comma: [",", "<"],
  Quote: ["'", '"'],
  BracketLeft: ["[", "{"],
  BracketRight: ["]", "}"],
  Backslash: ["\\", "|"],
  Backquote: ["`", "~"],
  Space: [" ", " "],
  NumpadDecimal: [".", "."],
  NumpadAdd: ["+", "+"],
  NumpadSubtract: ["-", "-"],
  NumpadMultiply: ["*", "*"],
  NumpadDivide: ["/", "/"],
};

/** Russian ЙЦУКЕН → the Latin character on the same physical key. */
const RU_TO_EN: Record<string, string> = {
  й: "q", ц: "w", у: "e", к: "r", е: "t", н: "y", г: "u", ш: "i", щ: "o", з: "p",
  х: "[", ъ: "]", ф: "a", ы: "s", в: "d", а: "f", п: "g", р: "h", о: "j", л: "k",
  д: "l", ж: ";", э: "'", я: "z", ч: "x", с: "c", м: "v", и: "b", т: "n", ь: "m",
  б: ",", ю: ".", ё: "`",
  Й: "Q", Ц: "W", У: "E", К: "R", Е: "T", Н: "Y", Г: "U", Ш: "I", Щ: "O", З: "P",
  Х: "{", Ъ: "}", Ф: "A", Ы: "S", В: "D", А: "F", П: "G", Р: "H", О: "J", Л: "K",
  Д: "L", Ж: ":", Э: '"', Я: "Z", Ч: "X", С: "C", М: "V", И: "B", Т: "N", Ь: "M",
  Б: "<", Ю: ">", Ё: "~",
};

/** Azerbaijani Latin extras that can appear on letter keys. Digits stay digits. */
const AZ_TO_EN: Record<string, string> = {
  ə: "q", Ə: "Q",
};

export function charFromKeyboardEvent(event: {
  code?: string;
  key?: string;
  shiftKey?: boolean;
}): string | null {
  const code = event.code ?? "";
  if (code === "Enter" || code === "NumpadEnter" || code === "Tab") return null;
  const pair = CODE_CHARS[code];
  if (pair) return event.shiftKey ? pair[1] : pair[0];
  const key = event.key ?? "";
  if (key.length !== 1) return null;
  return normalizeLayoutChar(key);
}

export function normalizeLayoutChar(ch: string): string {
  return RU_TO_EN[ch] ?? AZ_TO_EN[ch] ?? ch;
}

export function normalizeLayoutString(raw: string): string {
  let out = "";
  for (const ch of raw) out += normalizeLayoutChar(ch);
  return out;
}

function tailOf(canonical: string): string {
  return canonical.slice(-4);
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function parseTrack1(raw: string): string | null {
  const start = raw.indexOf("%");
  if (start < 0) return null;
  const body = raw.slice(start + 1);
  const caret = body.indexOf("^");
  const chunk = caret >= 0 ? body.slice(0, caret) : body.replace(/\?.*$/, "");
  const account = digitsOnly(chunk.replace(/^[A-Za-z]/, ""));
  return ACCOUNT_RE.test(account) ? account : account.length >= 4 ? account : null;
}

function parseTrack2(raw: string): string | null {
  const start = raw.indexOf(";");
  if (start < 0) return null;
  const body = raw.slice(start + 1);
  const sep = body.search(/[=?]/);
  const chunk = sep >= 0 ? body.slice(0, sep) : body;
  const account = digitsOnly(chunk);
  return account.length >= 4 ? account : null;
}

function parseTrack3(raw: string): string | null {
  const plus = raw.indexOf("+");
  if (plus >= 0) {
    const body = raw.slice(plus + 1);
    const sep = body.search(/[=?]/);
    const chunk = sep >= 0 ? body.slice(0, sep) : body;
    const account = digitsOnly(chunk.replace(/^[0-9]{2}/, (m) => (chunk.length > 12 ? "" : m)));
    const fallback = digitsOnly(chunk);
    const pick = ACCOUNT_RE.test(fallback) ? fallback : account.length >= 4 ? account : fallback;
    return pick.length >= 4 ? pick : null;
  }
  return null;
}

function parseRfid(raw: string): string | null {
  const compact = raw.replace(/[\s:_-]/g, "").toUpperCase();
  return RFID_RE.test(compact) ? compact : null;
}

/**
 * Parse a completed wedge burst (sentinels optional). Manual prose returns manual.
 */
export function parseAccessCardPayload(rawInput: string): AccessCardParse {
  const raw = normalizeLayoutString(rawInput).replace(/[\r\n\t]+/g, "").trim();
  if (!raw) return { ok: false, reason: "empty" };

  const looksMsr =
    raw.includes("%") ||
    raw.includes(";") ||
    raw.includes("+") ||
    raw.includes("^") ||
    raw.includes("=");

  if (looksMsr) {
    const account = parseTrack1(raw) ?? parseTrack2(raw) ?? parseTrack3(raw);
    if (account && account.length >= 4) {
      return { ok: true, kind: "msr", canonical: account, tail: tailOf(account) };
    }
    const loose = digitsOnly(raw);
    if (loose.length >= 8 && loose.length <= 19) {
      return { ok: true, kind: "msr", canonical: loose, tail: tailOf(loose) };
    }
    return { ok: false, reason: "invalid" };
  }

  const rfid = parseRfid(raw);
  if (rfid) {
    return { ok: true, kind: "rfid", canonical: rfid, tail: tailOf(rfid) };
  }

  const digits = digitsOnly(raw);
  if (digits === raw && digits.length >= 8 && digits.length <= 19) {
    return { ok: true, kind: "msr", canonical: digits, tail: tailOf(digits) };
  }

  if (/^[0-9A-Za-z]+$/.test(raw) && raw.length >= 6 && raw.length <= 20) {
    const canonical = raw.toUpperCase();
    return { ok: true, kind: "rfid", canonical, tail: tailOf(canonical) };
  }

  if (/\s/.test(raw) || raw.length < 6) return { ok: false, reason: "manual" };
  return { ok: false, reason: "invalid" };
}

export const WEDGE_MAX_GAP_MS = 80;
export const WEDGE_MIN_LENGTH = 6;

export function isPinFieldTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { closest?: (s: string) => unknown };
  return Boolean(el.closest?.("[data-pin-field]"));
}

/** Short numeric PIN typing must not be treated as an RFID UID. */
export function shouldTreatBurstAsCard(payload: string, pinField: boolean): boolean {
  const parsed = parseAccessCardPayload(payload);
  if (!parsed.ok) return false;
  if (pinField && /^\d{4,8}$/.test(payload.trim())) return false;
  return true;
}

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean; closest?: (s: string) => unknown };
  const tag = (el.tagName ?? "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest?.("[contenteditable='true']"));
}
