import { Heart, Moon, Sun } from 'lucide-react';
import { THEMES, useTheme } from '../context/ThemeContext';
import type { ThemeName } from '../types/api';

const ICONS: Record<ThemeName, typeof Sun> = {
  light: Sun,
  dark: Moon,
  pink: Heart,
};

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="theme-switcher" role="radiogroup" aria-label="Тема оформления">
      {THEMES.map((item) => {
        const Icon = ICONS[item.id];
        const active = theme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={active}
            className={`theme-card theme-card-${item.id} ${active ? 'is-active' : ''}`}
            onClick={() => setTheme(item.id)}
          >
            <span className="theme-preview" aria-hidden="true">
              <span className="theme-preview-sidebar" />
              <span className="theme-preview-chat">
                <span className="theme-preview-bubble" />
                <span className="theme-preview-bubble theme-preview-bubble-own" />
              </span>
            </span>
            <span className="theme-card-label">
              <Icon size={14} fill={item.id === 'pink' && active ? 'currentColor' : 'none'} />
              {item.label}
            </span>
            <span className="theme-card-hint">{item.hint}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ThemeCycleButton({ className = '' }: { className?: string }) {
  const { theme, cycleTheme } = useTheme();
  const Icon = ICONS[theme];
  const current = THEMES.find((item) => item.id === theme);
  return (
    <button
      type="button"
      className={`icon-btn theme-cycle-btn ${className}`.trim()}
      onClick={cycleTheme}
      title={`Тема: ${current?.label ?? ''}. Нажмите, чтобы сменить`}
      aria-label={`Сменить тему (сейчас: ${current?.label ?? ''})`}
    >
      <Icon size={20} fill={theme === 'pink' ? 'currentColor' : 'none'} />
    </button>
  );
}
