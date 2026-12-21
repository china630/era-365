import { useEffect, useRef } from "react";
import {
  charFromKeyboardEvent,
  isPinFieldTarget,
  isTextEntryTarget,
  shouldTreatBurstAsCard,
  WEDGE_MAX_GAP_MS,
  WEDGE_MIN_LENGTH,
} from "./accessCardParse";

export function useAccessCardWedge(options: {
  enabled: boolean;
  mode: "always" | "idle-screen";
  onCard: (payload: string) => void;
}) {
  const onCardRef = useRef(options.onCard);
  onCardRef.current = options.onCard;

  useEffect(() => {
    if (!options.enabled) return;
    let buf = "";
    let lastAt = 0;
    let startedInField = false;
    let startedInPin = false;

    function reset() {
      buf = "";
      lastAt = 0;
      startedInField = false;
      startedInPin = false;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const now = Date.now();
      const inField = isTextEntryTarget(event.target);
      const gap = lastAt === 0 ? 0 : now - lastAt;
      if (lastAt !== 0 && gap > WEDGE_MAX_GAP_MS) reset();

      if (event.key === "Enter" || event.key === "Tab" || event.code === "Enter" || event.code === "NumpadEnter") {
        const payload = buf;
        const msrLead = payload.startsWith("%") || payload.startsWith(";") || payload.startsWith("+");
        const allow = options.mode === "always" || !startedInField || msrLead;
        const card = shouldTreatBurstAsCard(payload, startedInPin);
        reset();
        if (payload.length >= WEDGE_MIN_LENGTH && card && allow) {
          event.preventDefault();
          event.stopPropagation();
          onCardRef.current(payload);
        }
        return;
      }

      const ch = charFromKeyboardEvent(event);
      if (!ch) return;
      if (buf.length === 0) {
        startedInField = inField;
        startedInPin = isPinFieldTarget(event.target);
      }
      buf += ch;
      lastAt = now;
      const msrLead = buf.startsWith("%") || buf.startsWith(";") || buf.startsWith("+");
      if (msrLead) event.preventDefault();
    }

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [options.enabled, options.mode]);
}
