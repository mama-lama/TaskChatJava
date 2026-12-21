import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  api,
  ApiError,
  getErrorMessage,
  parseFieldErrors,
  readCookie,
  setUnauthorizedHandler,
} from './api';

describe('field error parsing', () => {
  it('splits "field: message" entries', () => {
    expect(
      parseFieldErrors([
        'username: Имя пользователя обязательно',
        'password: Пароль должен быть не короче 8 символов',
        'без поля',
      ]),
    ).toEqual({
      username: 'Имя пользователя обязательно',
      password: 'Пароль должен быть не короче 8 символов',
    });
  });

  it('keeps the first message for a field', () => {
    expect(parseFieldErrors(['email: Первое', 'email: Второе']).email).toBe('Первое');
  });
});

describe('readCookie', () => {
  it('reads and decodes cookie values', () => {
    document.cookie = 'XSRF-TOKEN=abc%3D123';
    expect(readCookie('XSRF-TOKEN')).toBe('abc=123');
    expect(readCookie('MISSING')).toBeNull();
  });
});

describe('api client', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-123';
    setUnauthorizedHandler(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setUnauthorizedHandler(null);
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('sends CSRF header and credentials for mutating requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 1, chatId: 2, sender: { id: 'u', username: 'u', displayName: 'U' }, text: 'hi' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await api.messages.send(2, 'hi');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/chats/2/messages');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    const headers = init.headers as Record<string, string>;
    expect(headers['X-XSRF-TOKEN']).toBe('token-123');
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('does not send CSRF header for GET requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await api.chats.list();

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers['X-XSRF-TOKEN']).toBeUndefined();
  });

  it('parses ProblemDetail errors and validation errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            type: 'about:blank',
            title: 'Bad Request',
            status: 400,
            detail: 'Ошибка валидации данных',
            errors: ['username: Имя пользователя обязательно'],
          }),
          { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );

    await expect(api.auth.register({ username: '', email: 'a@b.c', password: '12345678' })).rejects.toMatchObject({
      status: 400,
      detail: 'Ошибка валидации данных',
      fieldErrors: { username: 'Имя пользователя обязательно' },
    });
  });

  it('calls the unauthorized handler on 401 for protected requests', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 401, detail: 'Требуется авторизация' }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      ),
    );

    await expect(api.chats.list()).rejects.toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not call the unauthorized handler for login failures or /me probe', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        async () =>
          new Response(JSON.stringify({ status: 401, detail: 'Неверный логин или пароль' }), {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          }),
      ),
    );

    await expect(api.auth.login('u', 'wrong')).rejects.toBeInstanceOf(ApiError);
    await expect(api.auth.me()).rejects.toBeInstanceOf(ApiError);
    expect(handler).not.toHaveBeenCalled();
  });

  it('returns undefined for 204 responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(api.messages.markRead(2, 10)).resolves.toBeUndefined();
  });

  it('formats errors for the UI', () => {
    expect(getErrorMessage(new ApiError(403, 'Forbidden', 'Вы не участник этого чата'))).toBe(
      'Вы не участник этого чата',
    );
    expect(getErrorMessage(new Error('Failed to fetch'))).toBe('Нет соединения с сервером. Проверьте подключение.');
    expect(getErrorMessage(null)).toBe('Что-то пошло не так. Попробуйте ещё раз.');
  });
});
