import type { ReactNode } from 'react';
import { avatarGradient, getInitials } from '../lib/format';

interface AvatarProps {
  name: string;
  seed?: string;
  size?: 'xs' | 'sm' | 'header' | 'md' | 'lg' | 'xl';
  online?: boolean;
  icon?: ReactNode;
  variant?: 'user' | 'group' | 'room';
  className?: string;
}

export function Avatar({
  name,
  seed,
  size = 'md',
  online,
  icon,
  variant = 'user',
  className = '',
}: AvatarProps) {
  const background = icon ? undefined : avatarGradient(seed ?? name);
  return (
    <span
      className={`avatar avatar-${size} avatar-${variant} ${className}`.trim()}
      style={background ? { backgroundImage: background } : undefined}
      aria-hidden="true"
    >
      {icon ?? <span className="avatar-initials">{getInitials(name)}</span>}
      {online !== undefined && (
        <span className={`avatar-online ${online ? 'is-online' : 'is-offline'}`} title={online ? 'В сети' : 'Не в сети'} />
      )}
    </span>
  );
}
