import React, { useEffect, useRef, useState } from 'react';
import { Command, Globe, Palette } from 'lucide-react';
import { BRAND } from '../config/brand';
import { useI18n, type LocaleCode } from '../i18n';
import type { ThemeMode } from '../core/storage/types';

export interface MenuActionItem {
  id: string;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  separatorBefore?: boolean;
  onSelect: () => void;
}

export interface TopMenuDefinition {
  id: string;
  label: string;
  items: MenuActionItem[];
}

interface TopMenuBarProps {
  menus: TopMenuDefinition[];
  theme: ThemeMode;
  workspaceName: string;
  onThemeChange: (theme: ThemeMode) => void;
  onOpenCommandPalette: () => void;
}

export const TopMenuBar: React.FC<TopMenuBarProps> = ({
  menus,
  theme,
  workspaceName,
  onThemeChange,
  onOpenCommandPalette,
}) => {
  const { locale, setLocale, t } = useI18n();
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const barRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <header ref={barRef} className="top-menubar">
      <div className="menubar-left">
        <div className="brand-mark">
          <img src="./icons/icon-32.png" alt="" width={18} height={18} />
          <span>{BRAND.name}</span>
        </div>

        <nav aria-label="Application Menu" style={{ display: 'flex', alignItems: 'center', gap: '2px', flexWrap: 'wrap' }}>
          {menus.map((menu) => {
            const isOpen = openMenuId === menu.id;
            return (
              <div key={menu.id} className="menu-group">
                <button
                  type="button"
                  className="menu-trigger"
                  aria-haspopup="menu"
                  aria-expanded={isOpen}
                  onClick={() => setOpenMenuId(isOpen ? null : menu.id)}
                  onMouseEnter={() => {
                    if (openMenuId !== null) setOpenMenuId(menu.id);
                  }}
                >
                  {menu.label}
                </button>
                {isOpen && (
                  <div className="menu-dropdown" role="menu">
                    {menu.items.map((item) => (
                      <React.Fragment key={item.id}>
                        {item.separatorBefore && <div className="menu-sep" role="separator" />}
                        <button
                          type="button"
                          role="menuitem"
                          className="menu-item"
                          disabled={item.disabled}
                          onClick={() => {
                            setOpenMenuId(null);
                            item.onSelect();
                          }}
                        >
                          <span className="menu-item-left">{item.label}</span>
                          {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      <div className="menubar-right">
        <span className="badge" title={t.sidebar.workspaces}>
          {workspaceName}
        </span>

        <button
          type="button"
          className="btn-pill"
          onClick={onOpenCommandPalette}
          title={t.menu.commandPalette}
        >
          <Command size={13} aria-hidden="true" />
          <span>Ctrl+K</span>
        </button>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Palette size={14} aria-hidden="true" />
          <select
            aria-label={t.statusBar.themeSwitch}
            value={theme}
            onChange={(e) => onThemeChange(e.target.value as ThemeMode)}
            style={{ padding: '3px 6px', fontSize: '12px' }}
          >
            <option value="system">{t.menu.themeSystem}</option>
            <option value="light">{t.menu.themeLight}</option>
            <option value="dark">{t.menu.themeDark}</option>
            <option value="reading">{t.menu.themeReading}</option>
            <option value="high-contrast">{t.menu.themeHighContrast}</option>
          </select>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Globe size={14} aria-hidden="true" />
          <select
            aria-label={t.statusBar.languageSwitch}
            value={locale}
            onChange={(e) => setLocale(e.target.value as LocaleCode)}
            style={{ padding: '3px 6px', fontSize: '12px' }}
          >
            <option value="tr-TR">TR</option>
            <option value="en-US">EN</option>
          </select>
        </label>
      </div>
    </header>
  );
};
