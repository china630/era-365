import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import {
  CARD_CLASS,
  CARD_SHELL_CLASS,
  DANGER_BUTTON_CLASS,
  GHOST_BUTTON_CLASS,
  INPUT_CLASS,
  LABEL_CLASS,
  MODAL_CLASS,
  POS_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  SELECT_CLASS,
  SUCCESS_BUTTON_CLASS,
} from "./tokens";

type BtnKind = "primary" | "secondary" | "success" | "danger" | "ghost";

const KIND: Record<BtnKind, string> = {
  primary: PRIMARY_BUTTON_CLASS,
  secondary: SECONDARY_BUTTON_CLASS,
  success: SUCCESS_BUTTON_CLASS,
  danger: DANGER_BUTTON_CLASS,
  ghost: GHOST_BUTTON_CLASS,
};

export function Button({
  kind = "secondary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: BtnKind }) {
  return <button type="button" className={`${KIND[kind]} ${className}`.trim()} {...props} />;
}

export function SubmitButton({
  kind = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: BtnKind }) {
  return <button type="submit" className={`${KIND[kind]} ${className}`.trim()} {...props} />;
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className={LABEL_CLASS}>{label}</span>
      {children}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { pos?: boolean }>(function Input(
  { pos, className = "", ...props },
  ref,
) {
  return <input ref={ref} className={`${pos ? POS_INPUT_CLASS : INPUT_CLASS} ${className}`.trim()} {...props} />;
});

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${SELECT_CLASS} ${className}`.trim()} {...props} />;
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`min-h-[4.5rem] w-full rounded-lg border border-[#D5DADF] bg-white px-3 py-2 text-[13px] text-[#34495E] shadow-sm focus:outline-none focus:ring-1 focus:ring-[#2980B9] ${className}`.trim()}
      {...props}
    />
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  const painted = /(?:^|\s)!?(?:bg-|border-\[#|border-l-|border-amber)/.test(className);
  return <div className={`${painted ? CARD_SHELL_CLASS : CARD_CLASS} ${className}`.trim()}>{children}</div>;
}

export function Check({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="inline-flex min-h-14 items-center gap-2 text-[13px] text-[#34495E]">
      <input
        type="checkbox"
        aria-label={label}
        className="h-4 w-4 rounded border-[#D5DADF] text-[#2980B9] focus:ring-[#2980B9]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export function Modal({
  title,
  children,
  onClose,
  footer,
  closeLabel,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  closeLabel: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#34495E]/40 p-4"
      role="presentation"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className={MODAL_CLASS} role="dialog" aria-modal="true" aria-label={title}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-[18px] font-semibold text-[#34495E]">{title}</h2>
          <Button kind="ghost" className="h-8 min-h-8 w-8 px-0" aria-label={closeLabel} onClick={onClose}>
            ×
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer ? <div className="mt-4 flex justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Pill({
  tone = "ok",
  children,
  onClick,
  title,
}: {
  tone?: "ok" | "warn" | "bad" | "idle";
  children: ReactNode;
  onClick?: () => void;
  title?: string;
}) {
  const color =
    tone === "bad"
      ? "bg-[#FDEDEC] text-[#C0392B]"
      : tone === "warn"
        ? "bg-amber-50 text-amber-900"
        : tone === "idle"
          ? "bg-[#F4F5F7] text-[#7F8C8D]"
          : "bg-[#EAF3FB] text-[#2980B9]";
  const cls = `inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-semibold ${color}`;
  if (onClick) {
    return (
      <button type="button" className={cls} title={title} onClick={onClick}>
        {children}
      </button>
    );
  }
  return (
    <span className={cls} title={title}>
      {children}
    </span>
  );
}

export function List({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div role="list" className={`flex flex-col gap-2 ${className}`.trim()}>{children}</div>;
}

export function ListItem({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div role="listitem" className={className}>
      {children}
    </div>
  );
}
