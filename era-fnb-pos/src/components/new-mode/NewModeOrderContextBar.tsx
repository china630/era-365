"use client";

import { useTranslations } from "next-intl";

type Props = {
  tableCaption: string;
  hallName: string;
  covers: number;
  photosOn: boolean;
  onEditCovers: () => void;
  onTogglePhotos: () => void;
};

export default function NewModeOrderContextBar({
  tableCaption,
  hallName,
  covers,
  photosOn,
  onEditCovers,
  onTogglePhotos,
}: Props) {
  const t = useTranslations("elektra");

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#D5DADF] bg-white px-3 py-2">
      <span className="rounded-full bg-[#EAF3FB] px-2.5 py-1 text-xs font-semibold text-[#2980B9]">
        {t("tableBadge", { table: tableCaption, hall: hallName || t("allZones") })}
      </span>
      <button
        type="button"
        className="rounded-full bg-[#F4F6F7] px-2.5 py-1 text-xs font-semibold hover:bg-[#EBEDF0]"
        onClick={onEditCovers}
      >
        {t("guests", { count: covers })}
      </button>
      <button
        type="button"
        className={`ml-auto h-9 rounded-lg px-3 text-xs font-semibold ${
          photosOn ? "bg-[#2980B9] text-white" : "border border-[#D5DADF] bg-white text-[#34495E]"
        }`}
        onClick={onTogglePhotos}
      >
        {t("photos")}
      </button>
    </div>
  );
}