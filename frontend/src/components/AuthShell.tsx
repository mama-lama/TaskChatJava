import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { ThemeCycleButton } from './ThemeSwitcher';

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="auth-page">
      <ThemeCycleButton className="auth-theme-toggle" />

      <main className="auth-panel">
        <div className="auth-brand">
          <Logo />
        </div>
        <h1 className="auth-title">{title}</h1>
        <p className="auth-subtitle">{subtitle}</p>
        <div className="auth-card">{children}</div>
      </main>

      <p className="auth-copyright">TaskChat</p>
    </div>
  );
}
