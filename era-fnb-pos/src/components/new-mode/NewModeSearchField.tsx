"use client";

import { Search } from "lucide-react";
import { MODAL_INPUT_CLASS } from "@/lib/design-system";

type Props = {
  value: string;
  placeholder: string;
  ariaLabel: string;
  searchButtonLabel: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  clearButtonLabel?: string;
  onClear?: () => void;
};

export default function NewModeSearchField({
  value,
  placeholder,
  ariaLabel,
  searchButtonLabel,
  onChange,
  onSubmit,
  clearButtonLabel,
  onClear,
}: Props) {
  return (
    <div className="flex h-9 w-full items-stretch overflow-hidden rounded-lg border border-[#D5DADF] bg-white shadow-sm">
      <button
        type="button"
        className="inline-flex shrink-0 items-center justify-center border-r border-[#EBEDF0] px-2.5 text-[#5D6D7E] hover:bg-[#F4F6F7]"
        aria-label={searchButtonLabel}
        onClick={onSubmit}
      >
        <Search className="h-4 w-4" aria-hidden />
      </button>
      <input
        className="min-w-0 flex-1 border-0 bg-transparent px-2 text-sm text-[#2C3E50] placeholder:text-[#95A5A6] focus:outline-none focus:ring-0"
        type="text"
        inputMode="search"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      {value && onClear && clearButtonLabel ? (
        <button
          type="button"
          className="shrink-0 px-2 text-sm text-[#7F8C8D] hover:text-[#34495E]"
          aria-label={clearButtonLabel}
          onClick={onClear}
        >
          ✕
        </button>
      ) : null}
    </div>
  );
}