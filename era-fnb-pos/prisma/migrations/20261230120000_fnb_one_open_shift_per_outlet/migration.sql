-- One OPEN shift per outlet (concurrent auto-open race guard).
CREATE UNIQUE INDEX IF NOT EXISTS "pos_shifts_one_open_per_outlet"
  ON "pos_shifts" ("outlet_id")
  WHERE "status" = 'OPEN';