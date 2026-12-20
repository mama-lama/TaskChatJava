import { describe, expect, it } from 'vitest';
import {
  applyIncoming,
  applySendSuccess,
  createOptimisticMessage,
  groupMessages,
  markFailed,
  markPending,
  mergeOlderPage,
  newestRealMessageId,
  oldestRealMessageId,
  sortMessages,
  toUiMessage,
  type UiMessage,
} from '../lib/messages';
import type { Message } from '../types/api';

const ME = { id: 'me-id', username: 'me', displayName: 'Я' };
const OTHER = { id: 'other-id', username: 'other', displayName: 'Другой' };

function msg(id: number, overrides: Partial<Message> = {}): Message {
  return {
    id,
    chatId: 1,
    sender: OTHER,
    text: `message ${id}`,
    createdAt: new Date(2026, 11, 20, 10, id, 0).toISOString(),
    editedAt: null,
    deletedAt: null,
    ...overrides,
  };
}

function ui(messages: Message[]): UiMessage[] {
  return messages.map(toUiMessage);
}

describe('message merging', () => {
  it('keeps real messages sorted by id and pending messages at the end', () => {
    const pending = createOptimisticMessage('local-1', 1, ME, 'pending text');
    const result = sortMessages([pending, toUiMessage(msg(3)), toUiMessage(msg(1)), toUiMessage(msg(2))]);
    expect(result.map((item) => item.id)).toEqual([1, 2, 3, pending.id]);
  });

  it('deduplicates messages received over WebSocket', () => {
    const initial = ui([msg(1), msg(2)]);
    const next = applyIncoming(initial, msg(2), ME.id);
    expect(next).toHaveLength(2);
  });

  it('reconciles an optimistic own message with the server echo', () => {
    const optimistic = createOptimisticMessage('local-1', 1, ME, 'привет');
    const withPending = [...ui([msg(1)]), optimistic];
    const echoed = msg(2, { sender: ME, text: 'привет' });
    const result = applyIncoming(withPending, echoed, ME.id);
    expect(result.filter((item) => item.status === 'pending')).toHaveLength(0);
    expect(result.find((item) => item.id === 2)?.status).toBe('sent');
    expect(result).toHaveLength(2);
  });

  it('replaces local message when REST send succeeds even after WS echo', () => {
    const optimistic = createOptimisticMessage('local-1', 1, ME, 'текст');
    const saved = msg(5, { sender: ME, text: 'текст' });
    const afterEcho = applyIncoming([optimistic], saved, ME.id);
    const afterRest = applySendSuccess(afterEcho, 'local-1', saved);
    expect(afterRest).toHaveLength(1);
    expect(afterRest[0]).toMatchObject({ id: 5, status: 'sent' });
  });

  it('marks failed and allows retry', () => {
    const optimistic = createOptimisticMessage('local-2', 1, ME, 'не ушло');
    const failed = markFailed([optimistic], 'local-2', 'Нет сети');
    expect(failed[0].status).toBe('failed');
    expect(failed[0].error).toBe('Нет сети');
    const pending = markPending(failed, 'local-2');
    expect(pending[0].status).toBe('pending');
    expect(pending[0].error).toBeUndefined();
  });

  it('merges older page without duplicates', () => {
    const current = ui([msg(4), msg(5)]);
    const merged = mergeOlderPage(current, [msg(2), msg(3), msg(4)]);
    expect(merged.map((item) => item.id)).toEqual([2, 3, 4, 5]);
  });

  it('finds oldest and newest real message ids', () => {
    const pending = createOptimisticMessage('local-3', 1, ME, 'pending');
    const list = [...ui([msg(7), msg(3), msg(10)]), pending];
    expect(oldestRealMessageId(list)).toBe(3);
    expect(newestRealMessageId(list)).toBe(10);
    expect(oldestRealMessageId([pending])).toBeNull();
  });
});

describe('groupMessages', () => {
  it('adds date separators and groups consecutive messages from one sender', () => {
    const day1 = new Date(2026, 11, 19, 12, 0, 0).toISOString();
    const list = ui([
      msg(1, { createdAt: day1, sender: OTHER }),
      msg(2, { createdAt: new Date(2026, 11, 20, 10, 0, 0).toISOString(), sender: OTHER }),
      msg(3, { createdAt: new Date(2026, 11, 20, 10, 1, 0).toISOString(), sender: OTHER }),
      msg(4, { createdAt: new Date(2026, 11, 20, 10, 2, 0).toISOString(), sender: ME }),
      msg(5, { createdAt: new Date(2026, 11, 20, 10, 20, 0).toISOString(), sender: ME }),
      msg(6, { createdAt: new Date(2026, 11, 20, 10, 21, 0).toISOString(), sender: OTHER }),
    ]);
    const items = groupMessages(list, ME.id);
    const dates = items.filter((item) => item.kind === 'date');
    expect(dates).toHaveLength(2);
    const messages = items.filter((item) => item.kind === 'message');
    // 2 and 3 are grouped together
    expect(messages[1]).toMatchObject({ showAuthor: true, isGroupStart: true, isGroupEnd: false });
    expect(messages[2]).toMatchObject({ showAuthor: false, isGroupStart: false, isGroupEnd: true });
    // own messages: 4 starts a group, 5 is 18 minutes later -> new group, author hidden for own
    expect(messages[3]).toMatchObject({ own: true, showAuthor: false, isGroupStart: true, isGroupEnd: true });
    expect(messages[4]).toMatchObject({ own: true, showAuthor: false, isGroupStart: true });
    // other user's message after a long pause starts a new group and shows author
    expect(messages[5]).toMatchObject({ own: false, showAuthor: true, isGroupStart: true, isGroupEnd: true });
  });

  it('starts a new group when sender changes even within the time window', () => {
    const base = new Date(2026, 11, 20, 10, 0, 0).getTime();
    const list = ui([
      msg(1, { createdAt: new Date(base).toISOString(), sender: OTHER }),
      msg(2, { createdAt: new Date(base + 30_000).toISOString(), sender: ME }),
    ]);
    const messages = groupMessages(list, ME.id).filter((item) => item.kind === 'message');
    expect(messages[0]).toMatchObject({ isGroupStart: true, isGroupEnd: true });
    expect(messages[1]).toMatchObject({ isGroupStart: true, isGroupEnd: true });
  });
});
