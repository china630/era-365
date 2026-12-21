-- Cash-in rows on the existing drawer table (milestone 2.4). Create-only.

ALTER TABLE "pos_cash_drops" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'DROP';
