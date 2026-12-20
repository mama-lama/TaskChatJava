import { describe, expect, it } from 'vitest';
import {
  avatarGradient,
  chatDisplayTitle,
  chatPreviewText,
  formatDayLabel,
  formatShortDate,
  formatTime,
  getInitials,
  plural,
  participantsLabel,
  toPositiveInt,
  userDisplayName,
} from './format';
import type { ChatSummary } from '../types/api';

const NOW = new Date(2026, 11, 20, 15, 30, 0);

describe('format helpers', () => {
  it('builds initials', () => {
    expect(getInitials('Алиса Иванова')).toBe('АИ');
    expect(getInitials('alice')).toBe('AL');
    expect(getInitials('  ')).toBe('?');
    expect(getInitials('Иван Петров Сидоров')).toBe('ИП');
  });

  it('returns stable avatar gradients', () => {
    expect(avatarGradient('user-1')).toBe(avatarGradient('user-1'));
    expect(avatarGradient('user-1')).toContain('linear-gradient');
  });

  it('resolves display name fallback', () => {
    expect(userDisplayName({ displayName: 'Алиса', username: 'alice' })).toBe('Алиса');
    expect(userDisplayName({ displayName: '', username: 'alice' })).toBe('alice');
    expect(userDisplayName(null)).toBe('Пользователь');
  });

  it('formats day labels relative to now', () => {
    expect(formatDayLabel(new Date(2026, 11, 20, 9, 0), NOW)).toBe('Сегодня');
    expect(formatDayLabel(new Date(2026, 11, 19, 23, 59), NOW)).toBe('Вчера');
    expect(formatDayLabel(new Date(2026, 10, 5, 12, 0), NOW)).toBe('5 ноября');
    expect(formatDayLabel(new Date(2025, 10, 5, 12, 0), NOW)).toContain('2025');
  });

  it('formats short dates', () => {
    expect(formatShortDate(new Date(2026, 11, 20, 9, 5), NOW)).toBe(formatTime(new Date(2026, 11, 20, 9, 5)));
    expect(formatShortDate(new Date(2026, 11, 19, 9, 5), NOW)).toBe('вчера');
    expect(formatShortDate(new Date(2026, 10, 5, 9, 5), NOW)).toBe('05.11');
  });

  it('pluralizes Russian nouns', () => {
    expect(plural(1, ['участник', 'участника', 'участников'])).toBe('участник');
    expect(plural(2, ['участник', 'участника', 'участников'])).toBe('участника');
    expect(plural(5, ['участник', 'участника', 'участников'])).toBe('участников');
    expect(plural(11, ['участник', 'участника', 'участников'])).toBe('участников');
    expect(plural(22, ['участник', 'участника', 'участников'])).toBe('участника');
    expect(participantsLabel(3)).toBe('3 участника');
  });

  it('derives chat title and preview', () => {
    const privateChat = {
      id: 1,
      type: 'PRIVATE',
      title: null,
      description: null,
      ownerId: null,
      createdAt: NOW.toISOString(),
      memberCount: 2,
      unreadCount: 0,
      lastMessage: null,
      peer: { id: 'p', username: 'bob', displayName: 'Боб' },
    } satisfies ChatSummary;
    expect(chatDisplayTitle(privateChat)).toBe('Боб');
    expect(chatPreviewText(privateChat, 'me')).toBe('Начните переписку');

    const groupChat: ChatSummary = {
      ...privateChat,
      type: 'GROUP',
      title: 'Команда',
      peer: null,
      lastMessage: {
        id: 9,
        sender: { id: 'me', username: 'me', displayName: 'Я' },
        text: 'Всем\nпривет',
        createdAt: NOW.toISOString(),
      },
    };
    expect(chatDisplayTitle(groupChat)).toBe('Команда');
    expect(chatPreviewText(groupChat, 'me')).toBe('Вы: Всем привет');
    expect(chatPreviewText(groupChat, 'other')).toBe('Я: Всем привет');
    expect(
      chatPreviewText(
        {
          ...groupChat,
          lastMessage: { ...groupChat.lastMessage!, sender: { id: 'u', username: 'u', displayName: 'Оля' } },
        },
        'me',
      ),
    ).toBe('Оля: Всем привет');
  });

  it('parses positive integer route params', () => {
    expect(toPositiveInt('42')).toBe(42);
    expect(toPositiveInt('0')).toBeNull();
    expect(toPositiveInt('-5')).toBeNull();
    expect(toPositiveInt('abc')).toBeNull();
    expect(toPositiveInt(null)).toBeNull();
  });
});
