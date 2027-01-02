"use client";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"] as const;

export default function PinPad(props: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  maxLength?: number;
  /** Tighter keypad for PIN login on smaller viewports. */
  compact?: boolean;
}) {
  const max = props.maxLength ?? 8;
  const keyClass = props.compact
    ? "min-h-11 rounded-lg border border-[#D5DADF] bg-white text-base font-semibold text-[#34495E] shadow-sm hover:bg-[#F4F5F7] disabled:opacity-50"
    : "min-h-14 rounded-lg border border-[#D5DADF] bg-white text-lg font-semibold text-[#34495E] shadow-sm hover:bg-[#F4F5F7] disabled:opacity-50";
  function press(key: (typeof KEYS)[number]) {
    if (props.disabled) return;
    if (key === "C") {
      props.onChange("");
      return;
    }
    if (key === "⌫") {
      props.onChange(props.value.slice(0, -1));
      return;
    }
    if (props.value.length >= max) return;
    props.onChange(props.value + key);
  }
  const masked = props.value.length > 0 ? "•".repeat(props.value.length) : "";
  return (
    <div>
      <p
        className="mb-2 text-center text-lg tracking-[0.35em] text-[#2C3E50] tabular-nums min-h-[1.75rem]"
        aria-live="polite"
        data-testid="pin-progress"
      >
        {masked}
      </p>
    <div className={`grid grid-cols-3 ${props.compact ? "gap-1.5" : "gap-2"}`} data-testid="pin-pad">
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          disabled={props.disabled}
          className={keyClass}
          onClick={() => press(key)}
        >
          {key}
        </button>
      ))}
    </div>
    </div>
  );
}
