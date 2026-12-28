import type { SupportChatWidgetProps } from "./SupportChatWidget";

/** Default staff support widget: same-origin BFF, no bearer in browser JS. */
export function staffSupportChatWidgetProps(
  satelliteKey?: string,
): SupportChatWidgetProps {
  return {
    apiBase: "/api/support",
    cookieSession: true,
    satellite: satelliteKey?.trim() || undefined,
  };
}