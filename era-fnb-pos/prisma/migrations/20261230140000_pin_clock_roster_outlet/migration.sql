-- PR1 clock-in: roster id + outlet on PIN clock events (additive).
ALTER TABLE "pin_clock_events" ADD COLUMN IF NOT EXISTS "staff_roster_id" TEXT;
ALTER TABLE "pin_clock_events" ADD COLUMN IF NOT EXISTS "outlet_id" TEXT;

CREATE INDEX IF NOT EXISTS "pin_clock_events_staff_roster_id_clocked_at_idx"
  ON "pin_clock_events" ("staff_roster_id", "clocked_at");

CREATE INDEX IF NOT EXISTS "pin_clock_events_outlet_id_clocked_at_idx"
  ON "pin_clock_events" ("outlet_id", "clocked_at");