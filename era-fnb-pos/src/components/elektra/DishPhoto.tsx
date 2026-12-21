"use client";

import { useState } from "react";
import { UtensilsCrossed } from "lucide-react";

const TINTS = ["#EAF3FB", "#E8F8F0", "#FEF5E7", "#F5EEF8", "#FDEDEC", "#EBF5FB"];

export function DishPhoto({
  name,
  imageUrl,
  categoryName,
  photosOn,
}: {
  name: string;
  imageUrl?: string | null;
  categoryName?: string;
  photosOn: boolean;
}) {
  const [broken, setBroken] = useState(false);
  if (!photosOn) return null;
  const tint = TINTS[Math.abs(hash(categoryName || name)) % TINTS.length];
  if (imageUrl && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- menu URLs are tenant-provided
      <img
        src={imageUrl}
        alt=""
        className="h-20 w-full rounded-md object-cover"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <div
      className="flex h-20 w-full items-center justify-center rounded-md"
      style={{ background: `linear-gradient(135deg, ${tint}, #ffffff)` }}
      aria-hidden
    >
      <UtensilsCrossed className="h-7 w-7 text-[#2980B9]" />
      <span className="sr-only">{name}</span>
    </div>
  );
}

function hash(value: string): number {
  let n = 0;
  for (let i = 0; i < value.length; i += 1) n = (n * 31 + value.charCodeAt(i)) | 0;
  return n;
}
