export function TimezoneSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const zones = ["Asia/Baku", "UTC", "Europe/Moscow"];
  return (
    <label className="shell-field">
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone}
          </option>
        ))}
      </select>
    </label>
  );
}

export function NumberSpinner({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="shell-field">
      {label}
      <input aria-label={label} type="number" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="shell-field">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

export function EnumSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="shell-field">
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

export function UrlField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="shell-field">
      {label}
      <input aria-label={label} type="url" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function PinField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="shell-field">
      {label}
      <input aria-label={label} type="password" inputMode="numeric" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function PrinterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="shell-field">
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

export function HostPortField({ label, host, port, onHost, onPort }: { label: string; host: string; port: number; onHost: (v: string) => void; onPort: (v: number) => void }) {
  return (
    <fieldset className="shell-field">
      <legend>{label}</legend>
      <input aria-label={`${label} host`} value={host} onChange={(e) => onHost(e.target.value)} />
      <input aria-label={`${label} port`} type="number" min={1} max={65535} value={port} onChange={(e) => onPort(Number(e.target.value))} />
    </fieldset>
  );
}
