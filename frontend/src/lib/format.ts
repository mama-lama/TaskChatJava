import type { ChatSummary, MessagePreview, User } from '../types/api';

// Solid-looking avatar tones; text on each tone keeps WCAG AA contrast.
const AVATAR_COLORS = [
  '#3f6e8c',
  '#7a5a8f',
  '#a3563f',
  '#3f7a63',
  '#8a6a2f',
  '#8f4a62',
  '#4f6592',
  '#6b5b45',
  '#5c4f86',
  '#2f7373',
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function avatarGradient(seed: string): string {
  const color = AVATAR_COLORS[hashString(seed || 'user') % AVATAR_COLORS.length];
  return `linear-gradient(135deg, ${color} 0%, ${color} 100%)`;
}

export function getInitials(name: string | null | undefined): string {
  const value = (name ?? '').trim();
  if (!value) {
    return '?';
  }
  const parts = value.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function userDisplayName(user: Pick<User, 'displayName' | 'username'> | null | undefined): string {
  if (!user) {
    return 'Пользователь';
  }
  return user.displayName?.trim() || user.username || 'Пользователь';
}

export function chatDisplayTitle(summary: Pick<ChatSummary, 'type' | 'title' | 'peer'>): string {
  if (summary.type === 'PRIVATE') {
    return userDisplayName(summary.peer);
  }
  return summary.title?.trim() || 'Без названия';
}

export function chatPreviewText(summary: ChatSummary, meId: string): string {
  const last = summary.lastMessage;
  if (!last) {
    return summary.type === 'PRIVATE' ? 'Начните переписку' : 'Сообщений пока нет';
  }
  const author = last.sender.id === meId ? 'Вы' : userDisplayName(last.sender);
  const text = last.text.replace(/\s+/g, ' ').trim();
  return `${author}: ${text}`;
}

export function messagePreviewFromMessage(message: {
  id: number;
  sender: User;
  text: string;
  createdAt: string;
}): MessagePreview {
  return {
    id: message.id,
    sender: message.sender,
    text: message.text,
    createdAt: message.createdAt,
  };
}

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function formatTime(value: string | Date): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(date);
}

export function formatDayLabel(value: string | Date, now: Date = new Date()): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const today = startOfDay(now);
  const day = startOfDay(date);
  const diffDays = Math.round((today.getTime() - day.getTime()) / 86_400_000);
  if (diffDays === 0) {
    return 'Сегодня';
  }
  if (diffDays === 1) {
    return 'Вчера';
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date);
}

export function formatShortDate(value: string | Date, now: Date = new Date()): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  if (isSameDay(date, now)) {
    return formatTime(date);
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(date, yesterday)) {
    return 'вчера';
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    ...(sameYear ? {} : { year: '2-digit' }),
  }).format(date);
}

export function formatFullDate(value: string | Date): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeTitle(value: string | Date): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function plural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) {
    return forms[2];
  }
  if (last > 1 && last < 5) {
    return forms[1];
  }
  if (last === 1) {
    return forms[0];
  }
  return forms[2];
}

export function participantsLabel(count: number): string {
  return `${count} ${plural(count, ['участник', 'участника', 'участников'])}`;
}

export function messagesWord(count: number): string {
  return `${count} ${plural(count, ['сообщение', 'сообщения', 'сообщений'])}`;
}

export function toPositiveInt(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) {
    return null;
  }
  const num = Number(value);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}
