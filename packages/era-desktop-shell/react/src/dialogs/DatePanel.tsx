import { useEffect, useState } from "react";

const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));

export function DatePanel({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [day, setDay] = useState(value.slice(-2) || "01");
  useEffect(() => setDay(value.slice(-2) || "01"), [value]);
  return (
    <div className="shell-field" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        {DAYS.map((item) => (
          <button key={item} type="button" aria-pressed={item === day} onClick={() => { setDay(item); onChange(`2026-12-${item}`); }}>
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}
