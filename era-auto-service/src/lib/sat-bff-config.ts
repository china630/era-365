import type { StaffSessionServiceKey } from "@era/contracts";

export const SAT_STAFF_SERVICE: StaffSessionServiceKey = "industry_auto_service";

if (!process.env.STAFF_SESSION_SERVICE_KEY) {
  process.env.STAFF_SESSION_SERVICE_KEY = SAT_STAFF_SERVICE;
}
