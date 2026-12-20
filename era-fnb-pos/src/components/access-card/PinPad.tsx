"use client";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"] as const;

export default function PinPad(props: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  maxLength?: number;
}) {
  const max = props.maxLength ?? 8;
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
  return (
    <div className="grid grid-cols-3 gap-2" data-testid="pin-pad">
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          disabled={props.disabled}
          className="min-h-14 rounded-lg border border-[#D5DADF] bg-white text-[18px] font-semibold text-[#34495E] shadow-sm hover:bg-[#F4F5F7] disabled:opacity-50"
          onClick={() => press(key)}
        >
          {key}
        </button>
      ))}
    </div>
  );
}
