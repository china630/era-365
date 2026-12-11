import { useEffect, useRef, type ReactNode } from "react";

export function DialogFrame({
  title,
  children,
  onCancel,
  onSubmit,
  labels,
  dirty,
}: {
  title: string;
  children: ReactNode;
  onCancel: () => void;
  onSubmit?: () => void;
  labels: { ok: string; cancel: string; apply?: string };
  dirty?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
      if (event.key === "Enter" && onSubmit && (event.target as HTMLElement).tagName !== "TEXTAREA") {
        event.preventDefault();
        onSubmit();
      }
    };
    const node = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    node?.querySelector<HTMLElement>("button, input, select")?.focus();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [onCancel, onSubmit]);
  return (
    <div className="shell-dialog__backdrop" onMouseDown={onCancel}>
      <div
        ref={ref}
        className="shell-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 className="shell-dialog__title">{title}</h2>
        <div className="shell-dialog__body">{children}</div>
        <div className="shell-dialog__footer">
          {labels.apply ? (
            <button type="button" className="shell-btn" onClick={onSubmit}>
              {labels.apply}
            </button>
          ) : null}
          <button type="button" className="shell-btn" onClick={onCancel}>
            {labels.cancel}
          </button>
          {onSubmit ? (
            <button type="button" className="shell-btn shell-btn--primary" onClick={onSubmit}>
              {labels.ok}
            </button>
          ) : (
            <button type="button" className="shell-btn shell-btn--primary" onClick={onCancel}>
              {labels.ok}
            </button>
          )}
        </div>
        {dirty ? <span className="shell-dialog__dirty" hidden /> : null}
      </div>
    </div>
  );
}
