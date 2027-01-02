"use client";

import type { ReactNode } from "react";

export type OutletTileRow = {
  id: string;
  code: string;
  name: string;
  shapeHint?: string | null;
};

type Props = {
  outlets: OutletTileRow[];
  busy?: boolean;
  onPick: (outlet: OutletTileRow) => void;
  /** Optional secondary line under the code (shift stats, shape label, …). */
  renderExtra?: (outlet: OutletTileRow, index: number) => ReactNode;
  className?: string;
};

const TILE_TINTS = ["#2980B9", "#1E8449", "#D68910"] as const;

/**
 * Wide outlet tiles in a responsive row (same pattern as new-mode /select-outlet).
 */
export default function OutletTileGrid({
  outlets,
  busy,
  onPick,
  renderExtra,
  className = "",
}: Props) {
  return (
    <div
      className={`grid gap-3 sm:grid-cols-2 lg:grid-cols-3 ${className}`}
      data-testid="outlet-tile-grid"
    >
      {outlets.map((outlet, index) => {
        const tint = TILE_TINTS[index % TILE_TINTS.length];
        return (
          <button
            key={outlet.id}
            type="button"
            disabled={busy}
            onClick={() => onPick(outlet)}
            className="overflow-hidden rounded-2xl border border-[#D5DADF] bg-white text-left shadow-sm transition hover:border-[#2980B9] disabled:opacity-60"
          >
            <div
              className="h-16 sm:h-20"
              style={{ background: `linear-gradient(135deg, ${tint}, #EBEDF0)` }}
              aria-hidden
            />
            <div className="space-y-0.5 p-3 sm:p-4">
              <p className="text-base font-semibold leading-snug text-[#2C3E50]">{outlet.name}</p>
              <p className="text-xs text-[#7F8C8D]">{outlet.code}</p>
              {renderExtra ? renderExtra(outlet, index) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}