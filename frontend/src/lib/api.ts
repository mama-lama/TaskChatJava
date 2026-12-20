import type {
  ChatDeletedPayload,
  ChatDetails,
  ChatMember,
  ChatSummary,
  Me,
  Message,
  MessagePage,
  PresenceEvent,
  RoomPage,
  TypingEvent,
  User,
  WsEvent,
} from '../types/api';

export type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function readCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export async function ensureCsrfToken(): Promise<string> {
  let token = readCookie('XSRF-TOKEN');
  if (token) {
    return token;
  }
  try {
    await fetch('/api/health', { credentials: 'include' });
  } catch {
    // ignore network errors here — the real request will report them
  }
  token = readCookie('XSRF-TOKEN');
  return token ?? '';
}

export interface ProblemBody {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  error?: string;
  instance?: string;
  errors?: string[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string;
  readonly errors: string[];
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, title: string, detail: string, errors: string[] = []) {
    super(detail || title || 'Ошибка запроса');
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.errors = errors;
    this.fieldErrors = parseFieldErrors(errors);
  }
}

export function parseFieldErrors(errors: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const raw of errors) {
    const separator = raw.indexOf(':');
    if (separator <= 0) {
      continue;
    }
    const field = raw.slice(0, separator).trim();
    const message = raw.slice(separator + 1).trim();
    if (field && message && !result[field]) {
      result[field] = message;
    }
  }
  return result;
}

export function getErrorMessage(error: unknown, fallback = 'Что-то пошло не так. Попробуйте ещё раз.'): string {
  if (error instanceof ApiError) {
    return error.detail || error.title || fallback;
  }
  if (error instanceof Error && error.message) {
    if (error.message === 'Failed to fetch' || error.name === 'TypeError') {
      return 'Нет соединения с сервером. Проверьте подключение.';
    }
    return error.message;
  }
  return fallback;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  skipAuthHandler?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET') {
    const token = await ensureCsrfToken();
    if (token) {
      headers['X-XSRF-TOKEN'] = token;
    }
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'include',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError(0, 'Network Error', 'Нет соединения с сервером. Проверьте подключение.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  let data: unknown = null;
  if (contentType.includes('json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    const text = await response.text();
    data = text || null;
  }

  if (!response.ok) {
    const problem = (data ?? {}) as ProblemBody;
    const detail =
      typeof problem.detail === 'string'
        ? problem.detail
        : typeof problem.error === 'string'
          ? problem.error
          : typeof data === 'string'
            ? data
            : '';
    const title = typeof problem.title === 'string' ? problem.title : response.statusText;
    const errors = Array.isArray(problem.errors) ? problem.errors.filter((item) => typeof item === 'string') : [];
    const apiError = new ApiError(response.status, title, detail, errors);

    if (response.status === 401 && !options.skipAuthHandler) {
      unauthorizedHandler?.();
    }
    throw apiError;
  }

  return data as T;
}

function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') {
      continue;
    }
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export interface RegisterPayload {
  username: string;
  email: string;
  displayName?: string;
  password: string;
}

export const api = {
  auth: {
    me: (signal?: AbortSignal) => request<Me>('/api/auth/me', { signal, skipAuthHandler: true }),
    login: (username: string, password: string) =>
      request<Me>('/api/auth/login', {
        method: 'POST',
        body: { username, password },
        skipAuthHandler: true,
      }),
    register: (payload: RegisterPayload) =>
      request<Me>('/api/auth/register', {
        method: 'POST',
        body: payload,
        skipAuthHandler: true,
      }),
    logout: () =>
      request<void>('/api/auth/logout', {
        method: 'POST',
        skipAuthHandler: true,
      }),
  },
  users: {
    search: (q: string, limit = 20, signal?: AbortSignal) =>
      request<User[]>(`/api/users${buildQuery({ q, limit })}`, { signal }),
    get: (id: string, signal?: AbortSignal) => request<User>(`/api/users/${id}`, { signal }),
    updateProfile: (displayName: string) =>
      request<Me>('/api/users/me', {
        method: 'PATCH',
        body: { displayName },
      }),
  },
  chats: {
    list: (signal?: AbortSignal) => request<ChatSummary[]>('/api/chats', { signal }),
    get: (id: number, signal?: AbortSignal) => request<ChatDetails>(`/api/chats/${id}`, { signal }),
    createPrivate: (otherUserId: string) =>
      request<ChatDetails>('/api/chats/private', {
        method: 'POST',
        body: { otherUserId },
      }),
    createGroup: (title: string, maxUsers: number) =>
      request<ChatDetails>('/api/chats/group', {
        method: 'POST',
        body: { title, maxUsers },
      }),
    update: (id: number, payload: { title?: string; description?: string }) =>
      request<ChatDetails>(`/api/chats/${id}`, {
        method: 'PATCH',
        body: payload,
      }),
    remove: (id: number) => request<void>(`/api/chats/${id}`, { method: 'DELETE' }),
    members: (id: number, signal?: AbortSignal) =>
      request<ChatMember[]>(`/api/chats/${id}/members`, { signal }),
    bans: (id: number, signal?: AbortSignal) => request<User[]>(`/api/chats/${id}/bans`, { signal }),
    presence: (id: number, signal?: AbortSignal) =>
      request<string[]>(`/api/chats/${id}/presence`, { signal }),
    addMember: (id: number, userId: string) =>
      request<ChatDetails>(`/api/chats/${id}/members`, {
        method: 'POST',
        body: { userId },
      }),
    removeMember: (id: number, userId: string) =>
      request<void>(`/api/chats/${id}/members/${userId}`, { method: 'DELETE' }),
    leave: (id: number) => request<void>(`/api/chats/${id}/leave`, { method: 'POST' }),
    ban: (id: number, userId: string) =>
      request<void>(`/api/chats/${id}/bans`, {
        method: 'POST',
        body: { userId },
      }),
    unban: (id: number, userId: string) =>
      request<void>(`/api/chats/${id}/bans/${userId}`, { method: 'DELETE' }),
  },
  rooms: {
    list: (params: { search?: string; page?: number; size?: number }, signal?: AbortSignal) =>
      request<RoomPage>(
        `/api/rooms${buildQuery({
          search: params.search ?? '',
          page: params.page ?? 0,
          size: params.size ?? 12,
        })}`,
        { signal },
      ),
    create: (payload: { title: string; description?: string }) =>
      request<ChatDetails>('/api/rooms', { method: 'POST', body: payload }),
    join: (id: number) => request<ChatDetails>(`/api/rooms/${id}/join`, { method: 'POST' }),
  },
  messages: {
    list: (
      chatId: number,
      params: { beforeId?: number; afterId?: number; limit?: number } = {},
      signal?: AbortSignal,
    ) =>
      request<MessagePage>(
        `/api/chats/${chatId}/messages${buildQuery({
          beforeId: params.beforeId,
          afterId: params.afterId,
          limit: params.limit ?? 50,
        })}`,
        { signal },
      ),
    send: (chatId: number, text: string) =>
      request<Message>(`/api/chats/${chatId}/messages`, {
        method: 'POST',
        body: { text },
      }),
    markRead: (chatId: number, messageId: number) =>
      request<void>(`/api/chats/${chatId}/read`, {
        method: 'POST',
        body: { messageId },
      }),
  },
};

export type {
  ChatDeletedPayload,
  ChatSummary,
  Me,
  Message,
  PresenceEvent,
  TypingEvent,
  WsEvent,
};
