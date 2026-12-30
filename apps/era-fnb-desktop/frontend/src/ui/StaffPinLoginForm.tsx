import { useState } from "react";
import { Button, Field, Input, SubmitButton } from "./primitives";

type Props = {
  tr: (key: string) => string;
  loginLabel: string;
  pinLabel: string;
  submitLabel: string;
  cardHint: string;
  busy: boolean;
  login: string;
  pin: string;
  onLoginChange: (value: string) => void;
  onPinChange: (value: string) => void;
  onSubmit: () => void;
};

export function StaffPinLoginForm({
  tr,
  loginLabel,
  pinLabel,
  submitLabel,
  cardHint,
  busy,
  login,
  pin,
  onLoginChange,
  onPinChange,
  onSubmit,
}: Props) {
  const pinReady = pin.replace(/\D/g, "").length >= 4;
  const loginReady = login.trim().length > 0;
  const canSubmit = loginReady && pinReady && !busy;

  function appendDigit(d: string) {
    if (pin.length >= 8) return;
    onPinChange((pin + d).slice(0, 8));
  }

  function backspace() {
    onPinChange(pin.slice(0, -1));
  }

  return (
    <div className="flex flex-col gap-3">
      <Field label={loginLabel}>
        <Input
          aria-label={loginLabel}
          value={login}
          maxLength={80}
          autoComplete="username"
          onChange={(e) => onLoginChange(e.target.value)}
        />
      </Field>
      <Field label={pinLabel}>
        <Input
          pos
          data-pin-field="true"
          aria-label={pinLabel}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={pin}
          maxLength={8}
          onChange={(e) => onPinChange(e.target.value.replace(/\D/g, "").slice(0, 8))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && canSubmit) {
              e.preventDefault();
              onSubmit();
            }
          }}
        />
      </Field>
      <p className="text-[13px] font-medium text-[#2980B9]">{cardHint}</p>
      <motionKeypad onDigit={appendDigit} onBack={backspace} onOk={() => canSubmit && onSubmit()} />
      <SubmitButton disabled={!canSubmit} onClick={onSubmit}>
        {submitLabel}
      </SubmitButton>
    </div>
  );
}

function motionKeypad({
  onDigit,
  onBack,
  onOk,
}: {
  onDigit: (d: string) => void;
  onBack: () => void;
  onOk: () => void;
}) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "✓"];
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="PIN keypad">
      {keys.map((key) => (
        <Button
          key={key}
          kind="secondary"
          className="min-h-12 text-lg"
          onClick={() => {
            if (key === "⌫") onBack();
            else if (key === "✓") onOk();
            else onDigit(key);
          }}
        >
          {key}
        </Button>
      ))}
    </div>
  );
}