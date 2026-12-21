export const MESSAGE_MAX_LENGTH = 4000;
export const TITLE_MAX_LENGTH = 100;
export const DESCRIPTION_MAX_LENGTH = 500;
export const DISPLAY_NAME_MAX_LENGTH = 64;
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,32}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginUsername(value: string): string | null {
  if (!value.trim()) {
    return 'Введите имя пользователя';
  }
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) {
    return 'Введите пароль';
  }
  if (value.length < 8) {
    return 'Пароль должен быть не короче 8 символов';
  }
  if (value.length > 72) {
    return 'Пароль не может быть длиннее 72 символов';
  }
  return null;
}

export function validateRegisterUsername(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Придумайте имя пользователя';
  }
  if (!USERNAME_PATTERN.test(trimmed)) {
    return '3–32 символа: латинские буквы, цифры и _';
  }
  return null;
}

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Введите email';
  }
  if (trimmed.length > 255) {
    return 'Email не может быть длиннее 255 символов';
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return 'Некорректный email';
  }
  return null;
}

export function validateDisplayName(value: string, required = true): string | null {
  const trimmed = value.trim();
  if (required && !trimmed) {
    return 'Отображаемое имя не может быть пустым';
  }
  if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) {
    return `Отображаемое имя не может быть длиннее ${DISPLAY_NAME_MAX_LENGTH} символов`;
  }
  return null;
}

export function validateTitle(value: string, label = 'Название'): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return `${label} не может быть пустым`;
  }
  if (trimmed.length > TITLE_MAX_LENGTH) {
    return `${label} не может быть длиннее ${TITLE_MAX_LENGTH} символов`;
  }
  return null;
}

export function validateDescription(value: string): string | null {
  if (value.trim().length > DESCRIPTION_MAX_LENGTH) {
    return `Описание не может быть длиннее ${DESCRIPTION_MAX_LENGTH} символов`;
  }
  return null;
}

export function validateMaxUsers(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Укажите максимальное число участников';
  }
  if (!/^\d+$/.test(trimmed)) {
    return 'Введите целое число от 1 до 500';
  }
  const num = Number(trimmed);
  if (num < 1 || num > 500) {
    return 'Максимум участников — от 1 до 500';
  }
  return null;
}

export function validateMessage(value: string): string | null {
  if (value.length > MESSAGE_MAX_LENGTH) {
    return `Сообщение слишком длинное — максимум ${MESSAGE_MAX_LENGTH} символов`;
  }
  return null;
}

export function sanitizeNextPath(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/login') || next.startsWith('/register')) {
    return '/chats';
  }
  return next;
}
