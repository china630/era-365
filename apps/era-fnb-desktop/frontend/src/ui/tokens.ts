/** ERA design tokens mirrored from packages/satellite-kit and era-fnb-pos. */

export const APP_SHELL_CLASS =
  "flex h-full min-h-0 flex-col overflow-hidden bg-[#EBEDF0] text-[13px] text-[#34495E] antialiased font-['Segoe_UI',system-ui,sans-serif]";

export const CARD_SHELL_CLASS = "rounded-2xl border shadow-sm";

export const CARD_CLASS = `${CARD_SHELL_CLASS} border-[#D5DADF] bg-white`;

export const PRIMARY_BUTTON_CLASS =
  "inline-flex min-h-14 shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold text-white bg-[#2980B9] shadow-sm transition hover:bg-[#2471A3] focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#2980B9] disabled:pointer-events-none disabled:opacity-50";

export const SECONDARY_BUTTON_CLASS =
  "inline-flex min-h-14 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#D5DADF] bg-white px-4 text-[13px] font-medium text-[#34495E] shadow-sm transition hover:bg-[#F4F5F7] focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#2980B9]/40 disabled:pointer-events-none disabled:opacity-50";

export const SUCCESS_BUTTON_CLASS =
  "inline-flex min-h-14 shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold text-white bg-[#27AE60] shadow-sm transition hover:bg-[#229954] focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#27AE60] disabled:pointer-events-none disabled:opacity-50";

export const DANGER_BUTTON_CLASS =
  "inline-flex min-h-14 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#C0392B] bg-white px-4 text-[13px] font-semibold text-[#C0392B] shadow-sm transition hover:bg-[#FDEDEC] focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#E74C3C] disabled:pointer-events-none disabled:opacity-50";

export const GHOST_BUTTON_CLASS =
  "inline-flex min-h-14 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-transparent bg-transparent px-3 text-[13px] font-medium text-[#7F8C8D] transition hover:bg-[#F4F5F7] focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#2980B9]/30 disabled:pointer-events-none disabled:opacity-50";

export const INPUT_CLASS =
  "box-border h-9 min-h-9 w-full rounded-lg border border-[#D5DADF] bg-white px-3 text-[13px] text-[#34495E] shadow-sm placeholder:text-[#7F8C8D] focus:outline-none focus:ring-1 focus:ring-[#2980B9] disabled:bg-[#F4F5F7] disabled:text-[#7F8C8D]";

export const POS_INPUT_CLASS =
  "box-border min-h-14 w-full rounded-lg border border-[#D5DADF] bg-white px-3 text-[13px] text-[#34495E] shadow-sm placeholder:text-[#7F8C8D] focus:outline-none focus:ring-1 focus:ring-[#2980B9] disabled:bg-[#F4F5F7] disabled:text-[#7F8C8D]";

export const SELECT_CLASS = INPUT_CLASS;

export const LABEL_CLASS = "mb-px block text-[13px] font-semibold text-[#34495E]";

export const MUTED_CLASS = "text-[11px] text-[#7F8C8D]";

export const MODAL_CLASS =
  "flex w-full max-w-lg max-h-[90vh] min-h-0 flex-col overflow-hidden rounded-2xl border border-[#D5DADF] bg-white p-6 shadow-lg";

export const CHIP_CLASS =
  "inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold";

export const QTY_BTN_CLASS =
  "inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[#D5DADF] bg-white text-[#34495E] shadow-sm hover:border-[#2980B9] disabled:opacity-50";
