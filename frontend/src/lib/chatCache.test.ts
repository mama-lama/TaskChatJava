import { describe, expect, it } from 'vitest';
import {
  applyMessageToChats,
  markChatRead,
  removeChatFromList,
  sortChats,
  updateUserInChats,
  upsertChat,
} from './chatCache';
import type { ChatSummary, Message } from '../types/api';

function chat(id: number, overrides: Partial<ChatSummary> = {}): ChatSummary {
  return {
    id,
    type: 'GROUP',
    title: `Чат ${id}`,
    description: null,
    ownerId: 'owner',
    createdAt: new Date(2026, 11, 20, 10, id).toISOString(),
    memberCount: 2,
    unreadCount: 0,
    lastMessage: null,
    peer: null,
    ...overrides,
  };
}

function message(chatId: number, id: number, senderId: string, createdAt: string): Message {
  return {
    id,
    chatId,
    sender: { id: senderId, username: senderId, displayName: senderId },
    text: 'привет',
    createdAt,
    editedAt: null,
    deletedAt: null,
  };
}

describe('chat cache helpers', () => {
  it('sorts chats by last activity descending', () => {
    const list = [
      chat(1, { createdAt: '2026-12-20T10:00:00Z' }),
      chat(2, { createdAt: '2026-12-19T10:00:00Z', lastMessage: { id: 5, sender: { id: 'a', username: 'a', displayName: 'A' }, text: 'x', createdAt: '2026-12-20T12:00:00Z' } }),
      chat(3, { createdAt: '2026-12-20T11:00:00Z' }),
    ];
    expect(sortChats(list).map((item) => item.id)).toEqual([2, 3, 1]);
  });

  it('upserts and removes chats', () => {
    const initial = [chat(1), chat(2)];
    const updated = upsertChat(initial, { ...chat(1), unreadCount: 3 });
    expect(updated.find((item) => item.id === 1)?.unreadCount).toBe(3);
    const added = upsertChat(updated, chat(3));
    expect(added).toHaveLength(3);
    expect(removeChatFromList(added, 2).map((item) => item.id)).toEqual(expect.arrayContaining([1, 3]));
    expect(removeChatFromList(added, 2)).toHaveLength(2);
  });

  it('increments unread count for a background message and updates preview', () => {
    const list = [chat(1, { unreadCount: 1 }), chat(2)];
    const next = applyMessageToChats(list, message(1, 10, 'other', '2026-12-20T14:00:00Z'), {
      currentUserId: 'me',
      isActivelyViewed: false,
    });
    const target = next!.find((item) => item.id === 1)!;
    expect(target.unreadCount).toBe(2);
    expect(target.lastMessage?.id).toBe(10);
    expect(next![0].id).toBe(1);
  });

  it('does not increment unread when chat is actively viewed or message is own', () => {
    const list = [chat(1)];
    const viewed = applyMessageToChats(list, message(1, 11, 'other', '2026-12-20T14:00:00Z'), {
      currentUserId: 'me',
      isActivelyViewed: true,
    });
    expect(viewed![0].unreadCount).toBe(0);
    const own = applyMessageToChats(list, message(1, 12, 'me', '2026-12-20T14:00:00Z'), {
      currentUserId: 'me',
      isActivelyViewed: false,
    });
    expect(own![0].unreadCount).toBe(0);
  });

  it('does not double count the same message', () => {
    const list = [chat(1)];
    const payload = message(1, 13, 'other', '2026-12-20T14:00:00Z');
    const once = applyMessageToChats(list, payload, { currentUserId: 'me', isActivelyViewed: false });
    const twice = applyMessageToChats(once, payload, { currentUserId: 'me', isActivelyViewed: false });
    expect(twice![0].unreadCount).toBe(1);
  });

  it('marks chat as read', () => {
    const list = [chat(1, { unreadCount: 4 })];
    expect(markChatRead(list, 1)![0].unreadCount).toBe(0);
    expect(markChatRead(undefined, 1)).toBeUndefined();
  });

  it('updates user display names in peers and previews', () => {
    const list = [
      chat(1, {
        type: 'PRIVATE',
        peer: { id: 'u1', username: 'u1', displayName: 'Старое имя' },
        lastMessage: { id: 1, sender: { id: 'u1', username: 'u1', displayName: 'Старое имя' }, text: 'hi', createdAt: '2026-12-20T10:00:00Z' },
      }),
    ];
    const updated = updateUserInChats(list, { id: 'u1', username: 'u1', displayName: 'Новое имя' })!;
    expect(updated[0].peer?.displayName).toBe('Новое имя');
    expect(updated[0].lastMessage?.sender.displayName).toBe('Новое имя');
  });
});
