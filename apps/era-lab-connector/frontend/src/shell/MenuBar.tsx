import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { Lang, MsgKey } from '../i18n';
import { MENUS, type MenuItemDef } from './menuConfig';
import './shell.css';

export { ACTION_IDS, MENUS } from './menuConfig';
export type { MenuItemDef, TopMenuDef } from './menuConfig';

export type MenuBarProps = {
  tr: (k: MsgKey) => string;
  onAction: (id: string) => void;
  techMode: boolean;
  lang?: Lang;
  scale?: 100 | 125 | 150;
  screen?: string;
  unmatchedBadge?: number;
  fullscreen?: boolean;
  hasSession?: boolean;
  itemDisabled?: (id: string) => boolean;
  itemDisabledReason?: (id: string) => string | undefined;
};

function menuLabel(
  tr: (k: MsgKey) => string,
  key: MsgKey,
  accel?: string,
  badge?: number,
) {
  let text = tr(key);
  if (badge != null && badge > 0) text = `${text} (${badge})`;
  if (!accel) return text;
  const i = text.toLowerCase().indexOf(accel.toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <u className="shell-menubar__u">{text[i]}</u>
      {text.slice(i + 1)}
    </>
  );
}

function itemChecked(
  item: MenuItemDef,
  props: MenuBarProps,
): boolean {
  const { techMode, lang, scale, screen, fullscreen } = props;
  if (item.toggle && item.id === 'tools.techMode') return techMode;
  if (item.toggle && item.id === 'view.fullscreen') return !!fullscreen;
  if (item.radio && item.id === 'view.tab.board') return screen === 'patients';
  if (item.radio && item.id === 'view.tab.unmatched') return screen === 'unmatched';
  if (item.radio && item.id === 'view.tab.incoming') return screen === 'incoming';
  if (item.radio && item.id === 'view.lang.az') return lang === 'az';
  if (item.radio && item.id === 'view.lang.ru') return lang === 'ru';
  if (item.radio && item.id === 'view.lang.en') return lang === 'en';
  if (item.radio && item.id === 'view.scale.100') return scale === 100;
  if (item.radio && item.id === 'view.scale.125') return scale === 125;
  if (item.radio && item.id === 'view.scale.150') return scale === 150;
  return false;
}

const TECH_ONLY_ACTIONS = new Set([
  'devices.testConnection',
  'devices.restart',
  'devices.testmap',
  'devices.releaseMode',
  'tools.packets',
]);

function defaultDisabled(id: string, props: MenuBarProps): boolean {
  if (id === 'file.logout' && props.hasSession === false) return true;
  if (TECH_ONLY_ACTIONS.has(id) && !props.techMode) return true;
  return false;
}

function isDisabled(id: string, props: MenuBarProps): boolean {
  if (props.itemDisabled?.(id)) return true;
  return defaultDisabled(id, props);
}

function disabledTitle(id: string, props: MenuBarProps): string | undefined {
  return props.itemDisabledReason?.(id);
}

type MenuItemRowProps = {
  item: MenuItemDef;
  menuBarProps: MenuBarProps;
  onRun: (id: string) => void;
};

function MenuItemRow({ item, menuBarProps, onRun }: MenuItemRowProps) {
  const { tr } = menuBarProps;
  const [subOpen, setSubOpen] = useState(false);
  const subTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSubTimer = () => {
    if (subTimer.current) {
      clearTimeout(subTimer.current);
      subTimer.current = null;
    }
  };

  useEffect(() => () => clearSubTimer(), []);

  if (item.separator) {
    return <li className="shell-menubar__sep" role="separator" />;
  }

  if (item.children?.length) {
    const Icon = item.icon;
    return (
      <li
        role="none"
        className="shell-menubar__submenu-wrap"
        onMouseEnter={() => {
          clearSubTimer();
          subTimer.current = setTimeout(() => setSubOpen(true), 80);
        }}
        onMouseLeave={() => {
          clearSubTimer();
          setSubOpen(false);
        }}
      >
        <button type="button" role="menuitem" className="shell-menubar__item" aria-haspopup="menu" aria-expanded={subOpen}>
          <span className="shell-menubar__icon" aria-hidden>
            {Icon ? <Icon size={14} strokeWidth={2} /> : null}
          </span>
          <span className="shell-menubar__check" aria-hidden />
          <span className="shell-menubar__label">{menuLabel(tr, item.key, item.accel)}</span>
          <span className="shell-menubar__subarrow" aria-hidden>
            ▸
          </span>
        </button>
        {subOpen ? (
          <ul className="shell-menubar__popup shell-menubar__popup--sub" role="menu">
            {item.children.map((child) => (
              <MenuItemRow key={child.id} item={child} menuBarProps={menuBarProps} onRun={onRun} />
            ))}
          </ul>
        ) : null}
      </li>
    );
  }

  const checked = itemChecked(item, menuBarProps);
  const disabled = isDisabled(item.id, menuBarProps);
  const title = disabled ? defaultTitle(item.id, menuBarProps) ?? disabledTitle(item.id, menuBarProps) : undefined;
  const Icon = item.icon;
  const badge = item.id === 'view.tab.unmatched' ? menuBarProps.unmatchedBadge : undefined;

  return (
    <li role="none">
      <button
        type="button"
        role="menuitem"
        className="shell-menubar__item"
        disabled={disabled}
        title={title}
        onClick={() => {
          if (!disabled) onRun(item.id);
        }}
      >
        <span className="shell-menubar__icon" aria-hidden>
          {Icon ? <Icon size={14} strokeWidth={2} /> : null}
        </span>
        <span className="shell-menubar__check" aria-hidden>
          {item.toggle || item.radio ? (checked ? '✓' : '') : ''}
        </span>
        <span className="shell-menubar__label">
          {menuLabel(tr, item.key, item.accel, item.id === 'view.tab.unmatched' ? badge : undefined)}
        </span>
        {item.shortcut ? <span className="shell-menubar__shortcut">{item.shortcut}</span> : null}
      </button>
    </li>
  );
}

function defaultTitle(id: string, props: MenuBarProps): string | undefined {
  if (TECH_ONLY_ACTIONS.has(id) && !props.techMode) {
    return props.tr('menu.disabled.techMode' as MsgKey);
  }
  if (id === 'file.logout' && props.hasSession === false) {
    return props.tr('menu.disabled.noSession' as MsgKey);
  }
  return undefined;
}

export function MenuBar(menuBarProps: MenuBarProps) {
  const { tr, onAction } = menuBarProps;
  const barId = useId();
  const [openId, setOpenId] = useState<string | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  }, []);

  const run = useCallback(
    (actionId: string) => {
      setOpenId(null);
      onAction(actionId);
    },
    [onAction],
  );

  const openMenu = useCallback(
    (menuId: string, immediate: boolean) => {
      clearHoverTimer();
      if (immediate) {
        setOpenId(menuId);
        return;
      }
      hoverTimer.current = setTimeout(() => setOpenId(menuId), 100);
    },
    [clearHoverTimer],
  );

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const el = e.target;
      if (el instanceof Element && !el.closest('.shell-menubar')) setOpenId(null);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => () => clearHoverTimer(), [clearHoverTimer]);

  return (
    <nav className="shell-menubar" role="menubar" aria-label={tr('appTitle')}>
      {MENUS.map((menu) => {
        const open = openId === menu.id;
        const popupId = `${barId}-${menu.id}`;
        const TopIcon = menu.icon;
        return (
          <div
            key={menu.id}
            className="shell-menubar__top"
            role="none"
            onMouseLeave={() => {
              clearHoverTimer();
            }}
          >
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={open}
              aria-controls={popupId}
              accessKey={menu.accessKey}
              className={`shell-menubar__trigger${open ? ' is-open' : ''}`}
              onClick={() => setOpenId(open ? null : menu.id)}
              onMouseEnter={() => {
                if (openId) openMenu(menu.id, true);
                else openMenu(menu.id, false);
              }}
            >
              <TopIcon className="shell-menubar__trigger-icon" size={14} strokeWidth={2} aria-hidden />
              {menuLabel(tr, menu.titleKey, menu.accessKey)}
            </button>
            {open ? (
              <ul id={popupId} className="shell-menubar__popup" role="menu">
                {menu.items.map((item, idx) => (
                  <MenuItemRow key={item.separator ? `sep-${menu.id}-${idx}` : item.id} item={item} menuBarProps={menuBarProps} onRun={run} />
                ))}
              </ul>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}