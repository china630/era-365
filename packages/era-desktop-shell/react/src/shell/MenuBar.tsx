import { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { TopMenuDef } from "./menuConfig";
import { buildMenuNav, initialMenuKeyState, reduceMenuKey, type MenuKeyState } from "./menuKeyboard";

export type MenuBarProps = {
  menus: TopMenuDef[];
  tr: (key: string) => string;
  onAction: (id: string) => void;
  loginMode?: boolean;
};

function label(tr: (key: string) => string, key: string, accel?: string) {
  const text = tr(key);
  if (!accel) return text;
  const i = text.toLocaleLowerCase().indexOf(accel.toLocaleLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <u className="shell-menubar__u">{text[i]}</u>
      {text.slice(i + 1)}
    </>
  );
}

export function MenuBar({ menus, tr, onAction }: MenuBarProps) {
  const nav = useMemo(() => buildMenuNav(menus), [menus]);
  const [keyState, setKeyState] = useState<MenuKeyState>(initialMenuKeyState);
  const [hover, setHover] = useState<number | null>(null);
  const openIndex = keyState.phase === "open" ? keyState.menuIndex : hover;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const altAlone = event.type === "keyup" && event.key === "Alt";
      const result = reduceMenuKey(
        keyState,
        {
          type: event.type === "keyup" ? "keyup" : "keydown",
          key: event.key,
          altKey: event.altKey,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          metaKey: event.metaKey,
          altAlone,
        },
        nav,
      );
      if (result.preventDefault) event.preventDefault();
      setKeyState(result.state);
      if (result.effect.type === "activate") onAction(result.effect.actionId);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, [keyState, nav, onAction]);

  return (
    <div className="shell-menubar" role="menubar" onMouseLeave={() => setHover(null)}>
      {menus.map((menu, index) => (
        <div
          key={menu.id}
          className="shell-menubar__top"
          onMouseEnter={() => {
            setHover(index);
            if (keyState.phase === "open") {
              setKeyState({ phase: "open", menuIndex: index, path: menu.items.length ? [0] : [] });
            }
          }}
        >
          <button
            type="button"
            className="shell-menubar__trigger"
            role="menuitem"
            aria-haspopup="true"
            aria-expanded={openIndex === index}
            onClick={() => setKeyState({ phase: "open", menuIndex: index, path: menu.items.length ? [0] : [] })}
          >
            {label(tr, menu.titleKey, menu.accessKey)}
          </button>
          {openIndex === index ? (
            <div className="shell-menu" role="menu">
              {menu.items.map((item) =>
                item.separator ? (
                  <div key={item.id} className="shell-menu__sep" role="separator" />
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className="shell-menu__item"
                    disabled={item.disabled}
                    title={item.disabled ? tr(item.disabledReasonKey ?? "shell.disabled") : undefined}
                    onClick={() => {
                      if (item.disabled || item.children?.length) return;
                      onAction(item.id);
                      setKeyState(initialMenuKeyState);
                      setHover(null);
                    }}
                  >
                    <span className="shell-menu__check">{item.checked ? "✓" : ""}</span>
                    <span className="shell-menu__label">{label(tr, item.key, item.accel)}</span>
                    {item.children?.length ? <ChevronRight size={14} /> : null}
                    {item.shortcut ? <span className="shell-menu__shortcut">{item.shortcut}</span> : null}
                  </button>
                ),
              )}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
