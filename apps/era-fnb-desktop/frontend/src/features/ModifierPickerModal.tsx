import { useState } from "react";
import type { CatalogItem } from "../bindings/types";
import { Button, Check, Field, Input, Modal, Select } from "../ui/primitives";

export function ModifierPickerModal({
  item,
  tr,
  onClose,
  onConfirm,
}: {
  item: CatalogItem;
  tr: (key: string) => string;
  onClose: () => void;
  onConfirm: (payload: {
    qty: number;
    portion: number;
    notes: string;
    seat: number;
    course: number;
    mods: { modifierId: string; name: string; priceDeltaAzn: number; qty: number }[];
  }) => Promise<void>;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [seat, setSeat] = useState(1);
  const [course, setCourse] = useState(1);
  const [qty, setQty] = useState("1");
  const [portion, setPortion] = useState(0);
  const [error, setError] = useState("");

  function toggleMod(group: CatalogItem["modifierGroups"][number], modId: string, on: boolean) {
    if (!on) {
      setChosen(chosen.filter((id) => id !== modId));
      return;
    }
    const inGroup = group.modifiers.filter((mod) => chosen.includes(mod.id)).length;
    if (group.maxSelect > 0 && inGroup >= group.maxSelect) return;
    setChosen([...chosen, modId]);
  }

  async function add() {
    const mods = item.modifierGroups.flatMap((group) =>
      group.modifiers.filter((mod) => chosen.includes(mod.id)).map((mod) => ({ modifierId: mod.id, name: mod.name, priceDeltaAzn: mod.priceDeltaAzn, qty: 1 })),
    );
    try {
      await onConfirm({ qty: Math.max(1, Number(qty) || 1), portion, notes, seat, course, mods });
    } catch (err) {
      setError(err instanceof Error ? err.message : "error");
    }
  }

  return (
    <Modal
      title={item.name}
      closeLabel={tr("shell.close")}
      onClose={onClose}
      footer={
        <>
          <Button kind="secondary" onClick={onClose}>
            {tr("shell.cancel")}
          </Button>
          <Button kind="primary" onClick={() => void add()}>
            {tr("ticket.add")}
          </Button>
        </>
      }
    >
      {item.portions.length > 0 ? (
        <Field label={tr("ticket.portion")}>
          <Select aria-label={tr("ticket.portion")} value={portion} onChange={(e) => setPortion(Number(e.target.value))}>
            <option value={0}>{item.name}</option>
            {item.portions.map((row) => (
              <option key={row.id} value={row.priceAzn}>
                {row.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {item.modifierGroups.map((group) => (
        <fieldset key={group.id} className="mt-3 rounded-xl border border-[#D5DADF] p-3">
          <legend className="px-1 text-[13px] font-semibold">
            {group.name}
            {group.required ? " *" : ""}
          </legend>
          {group.modifiers.map((mod) => (
            <Check key={mod.id} label={mod.name} checked={chosen.includes(mod.id)} onChange={(on) => toggleMod(group, mod.id, on)} />
          ))}
        </fieldset>
      ))}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label={tr("ticket.qty")}>
          <Input pos aria-label={tr("ticket.qty")} value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label={tr("ticket.seat")}>
          <Input pos type="number" min={1} aria-label={tr("ticket.seat")} value={seat} onChange={(e) => setSeat(Number(e.target.value))} />
        </Field>
        <Field label={tr("ticket.note")}>
          <Input pos aria-label={tr("ticket.note")} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <Field label={tr("ticket.course")}>
          <Select aria-label={tr("ticket.course")} value={course} onChange={(e) => setCourse(Number(e.target.value))}>
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
            <option value={0}>{tr("ticket.hold")}</option>
          </Select>
        </Field>
      </div>
      {error.startsWith("modifier_required") ? <p role="alert">{tr("ticket.needModifier")}</p> : null}
    </Modal>
  );
}
