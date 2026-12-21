import type { Message } from '../types/api';
import { formatDayLabel, formatTime, isSameDay } from './format';

export type MessageStatus = 'sent' | 'pending' | 'failed';

export interface UiMessage extends Message {
  localId?: string;
  status: MessageStatus;
  error?: string;
}

export interface DateItem {
  kind: 'date';
  key: string;
  label: string;
}

export interface MessageItem {
  kind: 'message';
  key: string;
  message: UiMessage;
  own: boolean;
  showAuthor: boolean;
  isGroupStart: boolean;
  isGroupEnd: boolean;
}

export type ChatListItem = DateItem | MessageItem;

export const GROUP_WINDOW_MS = 5 * 60 * 1000;

export function toUiMessage(message: Message): UiMessage {
  return { ...message, status: 'sent' };
}

function isReal(message: UiMessage): boolean {
  return message.id > 0;
}

export function sortMessages(messages: UiMessage[]): UiMessage[] {
  return [...messages].sort((a, b) => {
    const aReal = isReal(a);
    const bReal = isReal(b);
    if (aReal && bReal) {
      return a.id - b.id;
    }
    if (aReal !== bReal) {
      return aReal ? -1 : 1;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function upsertMessage(messages: UiMessage[], incoming: Message): UiMessage[] {
  const existingIndex = messages.findIndex((item) => item.id === incoming.id);
  if (existingIndex >= 0) {
    const next = [...messages];
    const existing = next[existingIndex];
    next[existingIndex] = { ...incoming, status: 'sent', localId: existing.localId };
    return next;
  }
  return sortMessages([...messages, toUiMessage(incoming)]);
}

/**
 * Applies a message received from the server (WS echo, user event, catch-up).
 * If the message is our own and matches a pending optimistic message, that pending
 * entry is reconciled instead of adding a duplicate bubble.
 */
export function applyIncoming(messages: UiMessage[], incoming: Message, currentUserId: string): UiMessage[] {
  const existingIndex = messages.findIndex((item) => item.id === incoming.id);
  if (existingIndex >= 0) {
    const next = [...messages];
    const existing = next[existingIndex];
    next[existingIndex] = { ...incoming, status: 'sent', localId: existing.localId };
    return next;
  }

  if (incoming.sender.id === currentUserId) {
    const pendingIndex = messages.findIndex(
      (item) =>
        (item.status === 'pending' || item.status === 'failed') &&
        item.sender.id === currentUserId &&
        item.text === incoming.text,
    );
    if (pendingIndex >= 0) {
      const next = [...messages];
      const pending = next[pendingIndex];
      next[pendingIndex] = { ...incoming, status: 'sent', localId: pending.localId };
      return sortMessages(next);
    }
  }

  return sortMessages([...messages, toUiMessage(incoming)]);
}

export function applySendSuccess(
  messages: UiMessage[],
  localId: string,
  serverMessage: Message,
): UiMessage[] {
  const withoutDuplicate = messages.filter(
    (item) => !(item.id === serverMessage.id && item.localId !== localId),
  );
  const pendingIndex = withoutDuplicate.findIndex(
    (item) => item.localId === localId && !isReal(item),
  );
  if (pendingIndex >= 0) {
    const next = [...withoutDuplicate];
    next[pendingIndex] = { ...serverMessage, status: 'sent', localId };
    return sortMessages(next);
  }
  const existingIndex = withoutDuplicate.findIndex((item) => item.id === serverMessage.id);
  if (existingIndex >= 0) {
    const next = [...withoutDuplicate];
    const existing = next[existingIndex];
    next[existingIndex] = { ...serverMessage, status: 'sent', localId: existing.localId ?? localId };
    return next;
  }
  return sortMessages([...withoutDuplicate, toUiMessage(serverMessage)]);
}

export function markFailed(messages: UiMessage[], localId: string, error: string): UiMessage[] {
  return messages.map((item) =>
    item.localId === localId && !isReal(item) ? { ...item, status: 'failed', error } : item,
  );
}

export function markPending(messages: UiMessage[], localId: string): UiMessage[] {
  return messages.map((item) =>
    item.localId === localId && !isReal(item) ? { ...item, status: 'pending', error: undefined } : item,
  );
}

export function createOptimisticMessage(
  localId: string,
  chatId: number,
  sender: Message['sender'],
  text: string,
): UiMessage {
  return {
    id: -Math.floor(Math.random() * 1_000_000_000) - 1,
    chatId,
    sender,
    text,
    createdAt: new Date().toISOString(),
    editedAt: null,
    deletedAt: null,
    localId,
    status: 'pending',
  };
}

export function oldestRealMessageId(messages: UiMessage[]): number | null {
  let oldest: number | null = null;
  for (const item of messages) {
    if (item.id > 0 && (oldest === null || item.id < oldest)) {
      oldest = item.id;
    }
  }
  return oldest;
}

export function newestRealMessageId(messages: UiMessage[]): number | null {
  let newest: number | null = null;
  for (const item of messages) {
    if (item.id > 0 && (newest === null || item.id > newest)) {
      newest = item.id;
    }
  }
  return newest;
}

export function mergeOlderPage(messages: UiMessage[], page: Message[]): UiMessage[] {
  const known = new Set(messages.map((item) => item.id));
  const fresh = page.filter((item) => !known.has(item.id)).map(toUiMessage);
  if (fresh.length === 0) {
    return messages;
  }
  return sortMessages([...fresh, ...messages]);
}

export function mergeNewer(messages: UiMessage[], incoming: Message[], currentUserId: string): UiMessage[] {
  let result = messages;
  for (const item of incoming) {
    result = applyIncoming(result, item, currentUserId);
  }
  return result;
}

export function groupMessages(messages: UiMessage[], currentUserId: string): ChatListItem[] {
  const items: ChatListItem[] = [];
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    const date = new Date(message.createdAt);
    const previous = index > 0 ? messages[index - 1] : null;
    const next = index < messages.length - 1 ? messages[index + 1] : null;

    const prevDate = previous ? new Date(previous.createdAt) : null;
    const nextDate = next ? new Date(next.createdAt) : null;

    const showDate = !prevDate || !isSameDay(date, prevDate);
    if (showDate) {
      items.push({
        kind: 'date',
        key: `date-${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
        label: formatDayLabel(date),
      });
    }

    const sameGroupWithPrev =
      !!previous &&
      !!prevDate &&
      !showDate &&
      previous.sender.id === message.sender.id &&
      date.getTime() - prevDate.getTime() <= GROUP_WINDOW_MS &&
      date.getTime() - prevDate.getTime() >= 0;

    const sameGroupWithNext =
      !!next &&
      !!nextDate &&
      isSameDay(date, nextDate) &&
      next.sender.id === message.sender.id &&
      nextDate.getTime() - date.getTime() <= GROUP_WINDOW_MS;

    const own = message.sender.id === currentUserId;
    items.push({
      kind: 'message',
      key: message.localId ?? `msg-${message.id}`,
      message,
      own,
      showAuthor: !own && !sameGroupWithPrev,
      isGroupStart: !sameGroupWithPrev,
      isGroupEnd: !sameGroupWithNext,
    });
  }
  return items;
}

export function messageTimeTitle(message: Pick<Message, 'createdAt'>): string {
  return `${formatDayLabel(message.createdAt)}, ${formatTime(message.createdAt)}`;
}
