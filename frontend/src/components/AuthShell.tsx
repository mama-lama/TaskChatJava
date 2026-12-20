import type { ReactNode } from 'react';
import { Hash, MessageSquareHeart, Sparkles, UsersRound, Zap } from 'lucide-react';
import { Logo } from './Logo';
import { ThemeCycleButton } from './ThemeSwitcher';

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

const FEATURES = [
  { icon: Zap, text: 'Мгновенные сообщения в реальном времени' },
  { icon: UsersRound, text: 'Личные чаты и группы для близких' },
  { icon: Hash, text: 'Публичные комнаты на любой вкус' },
];

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="auth-page">
      <div className="auth-blobs" aria-hidden="true">
        <span className="auth-blob auth-blob-1" />
        <span className="auth-blob auth-blob-2" />
        <span className="auth-blob auth-blob-3" />
      </div>
      <ThemeCycleButton className="auth-theme-toggle" />

      <div className="auth-card">
        <aside className="auth-hero">
          <Logo />
          <div className="auth-hero-body">
            <span className="auth-hero-chip">
              <Sparkles size={13} />
              Уютный мессенджер
            </span>
            <h1>
              Общение, которое <span className="auth-hero-highlight">согревает</span>
            </h1>
            <p>Личные переписки, дружные группы и публичные комнаты — всё в одном месте.</p>
          </div>

          <ul className="auth-features">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text}>
                <span className="auth-feature-icon">
                  <Icon size={15} />
                </span>
                {text}
              </li>
            ))}
          </ul>

          <div className="auth-preview" aria-hidden="true">
            <div className="auth-preview-bubble other">
              <span className="auth-preview-avatar" />
              Привет! Как дела? <MessageSquareHeart size={14} />
            </div>
            <div className="auth-preview-bubble own">Всё отлично, как раз пишу тебе!</div>
            <div className="auth-preview-bubble other">
              <span className="auth-preview-avatar" />
              Отлично, давай поболтаем ✨
            </div>
          </div>
        </aside>

        <section className="auth-form-panel">
          <div className="auth-form-head">
            <span className="auth-form-mobile-logo">
              <Logo />
            </span>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          {children}
        </section>
      </div>
      <p className="auth-copyright">TaskChat · учебный проект, сделан с душой</p>
    </div>
  );
}
