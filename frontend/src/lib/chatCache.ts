import type { ChatDetails, ChatSummary, Message, User } from '../types/api';
import { messagePreviewFromMessage } from './format';

export function chatActivityTime(chat: ChatSummary): number {
  const value = chat.lastMessage?.createdAt ?? chat.createdAt;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

export function sortChats(chats: ChatSummary[]): ChatSummary[] {
  return [...chats].sort((a, b) => chatActivityTime(b) - chatActivityTime(a));
}

export function upsertChat(chats: ChatSummary[] | undefined, summary: ChatSummary): ChatSummary[] {
  const list = chats ?? [];
  const index = list.findIndex((chat) => chat.id === summary.id);
  const next = index >= 0 ? list.map((chat) => (chat.id === summary.id ? summary : chat)) : [...list, summary];
  return sortChats(next);
}

export function removeChatFromList(chats: ChatSummary[] | undefined, chatId: number): ChatSummary[] {
  return (chats ?? []).filter((chat) => chat.id !== chatId);
}

export function markChatRead(chats: ChatSummary[] | undefined, chatId: number): ChatSummary[] | undefined {
  if (!chats) {
    return chats;
  }
  let changed = false;
  const next = chats.map((chat) => {
    if (chat.id === chatId && chat.unreadCount !== 0) {
      changed = true;
      return { ...chat, unreadCount: 0 };
    }
    return chat;
  });
  return changed ? next : chats;
}

export function applyMessageToChats(
  chats: ChatSummary[] | undefined,
  message: Message,
  options: { currentUserId: string; isActivelyViewed: boolean },
): ChatSummary[] | undefined {
  if (!chats) {
    return chats;
  }
  const index = chats.findIndex((chat) => chat.id === message.chatId);
  if (index < 0) {
    return chats;
  }
  const target = chats[index];
  const preview = messagePreviewFromMessage(message);
  const alreadyCounted = target.lastMessage?.id === message.id;
  const fromOther = message.sender.id !== options.currentUserId;
  const unreadCount =
    alreadyCounted
      ? target.unreadCount
      : options.isActivelyViewed || !fromOther
        ? target.unreadCount
        : target.unreadCount + 1;
  const updated: ChatSummary = {
    ...target,
    lastMessage: preview,
    unreadCount: Math.max(0, unreadCount),
  };
  const next = [...chats];
  next[index] = updated;
  return sortChats(next);
}

export function updateUserInChats(chats: ChatSummary[] | undefined, user: User): ChatSummary[] | undefined {
  if (!chats) {
    return chats;
  }
  let changed = false;
  const next = chats.map((chat) => {
    let updated = chat;
    if (chat.peer && chat.peer.id === user.id) {
      updated = { ...updated, peer: { ...updated.peer, ...user } };
    }
    if (updated.lastMessage && updated.lastMessage.sender.id === user.id) {
      updated = {
        ...updated,
        lastMessage: { ...updated.lastMessage, sender: { ...updated.lastMessage.sender, ...user } },
      };
    }
    if (updated !== chat) {
      changed = true;
    }
    return updated;
  });
  return changed ? next : chats;
}

export function updateUserInChatDetails(
  details: ChatDetails | undefined,
  user: User,
): ChatDetails | undefined {
  if (!details) {
    return details;
  }
  let changed = false;
  const members = details.members.map((member) => {
    if (member.userId === user.id) {
      changed = true;
      return { ...member, username: user.username, displayName: user.displayName };
    }
    return member;
  });
  let peer = details.peer;
  if (peer && peer.id === user.id) {
    peer = { ...peer, ...user };
    changed = true;
  }
  return changed ? { ...details, members, peer } : details;
}
