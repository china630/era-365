/**
 * Shell-parity contract. One object, imported by the gate.
 *
 * Decided by the owner (2026-12-06 23:45) and hardcoded here:
 * - Header right cluster, left to right: status, plan, language, support, bell, organization, profile
 *   (the code's tier slot is "plan"; the locale slot is "language").
 * - Page title is 20px on every web UI, including Finance.
 * - Every industry satellite has a summary home at `/` (hotel and bank included).
 * - Finance super-admin pages use this same shell; extra items are super-admin only.
 *
 * Still the recommended value from the UI audit, not restated as an owner decision:
 * - Body font 12.8px on desktop (via `html { font-size: 12.8px }` + `body { font-size: 1rem }`).
 * - Full-screen boards keep the header visible (no fixed inset-0 dialog over the shell).
 *
 * Desktop geometry below is the legacy 16px-root contract scaled by `DESKTOP_ROOT_FONT_PX / 16`
 * so rem-based shell chrome matches the gate after global root scaling.
 */

/** Matches `packages/satellite-kit/src/ui/era-desktop-root-scale.css` */
export const DESKTOP_ROOT_FONT_PX = 12.8;
const DESKTOP_UI_SCALE = DESKTOP_ROOT_FONT_PX / 16;

function desktopPx(legacy16pxBaseline) {
  return Math.round(legacy16pxBaseline * DESKTOP_UI_SCALE * 10) / 10;
}

export const SHELL_CONTRACT = {
  headerRightOrder: ["status", "plan", "language", "support", "bell", "organization", "profile"],
  pageTitleFontSizePx: desktopPx(20),
  pageTitleFontWeight: "600",
  pageTitleLineHeightPx: desktopPx(28),
  pageTitleColor: "rgb(52, 73, 94)",
  pageTitleTopPx: desktopPx(80),
  bodyFontSizePx: DESKTOP_ROOT_FONT_PX,
  bodyFontFamilyPrefix: '"Segoe UI"',
  bodyBackground: "rgb(235, 237, 240)",
  bodyColor: "rgb(52, 73, 94)",
  fullscreenKeepsHeader: true,
  headerHeightPx: desktopPx(64),
  sidebarExpandedPx: desktopPx(280),
  // Inline padding matches header inset (`sm:px-6`). Top padding keeps title at pageTitleTopPx.
  mainPaddingDesktop: {
    top: desktopPx(16),
    right: desktopPx(24),
    bottom: desktopPx(32),
    left: desktopPx(24),
  },
  mainPaddingMobileBottomPx: 96,
  // Measured at 12.8px root: `py-2` (rem) + `text-base` (1rem body text).
  sidebarLinkHeightPx: 32.5,
  sidebarLinkFontSizePx: DESKTOP_ROOT_FONT_PX,
  sidebarLinkWeightActive: "600",
  sidebarLinkWeightInactive: "500",
  accentColor: "rgb(41, 128, 185)",
  bellAriaAz: "Bildirişlər",
  everySatelliteHasSummaryHome: true,
  financeSuperAdminUsesCommonShell: true,
  financeSuperAdminRoute: "/admin/data",
};

/** Industry satellites that must serve a summary home at `/`. */
export const SUMMARY_HOME_APP_IDS = [
  "logistics",
  "wholesale",
  "auto-service",
  "construction",
  "retail-pos",
  "crm",
  "bank",
  "clinic",
  "fnb-pos",
  "hotel-pms",
];

export function headerOrderExpected() {
  return SHELL_CONTRACT.headerRightOrder.join(">");
}