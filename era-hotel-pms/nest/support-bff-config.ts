import { configureSupportBff } from "@era/satellite-kit/support/bff-bindings";
import { loadHotelSessionUser } from "@/lib/auth/session";

configureSupportBff({
  satelliteKey: "industry_hotel_pms",
  loadStaffUser: loadHotelSessionUser,
});

export {};