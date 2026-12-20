import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, getErrorMessage } from '../lib/api';
import { applyMessageToChats, markChatRead } from '../lib/chatCache';
import {
  applyIncoming,
  applySendSuccess,
  createOptimisticMessage,
  markFailed,
  markPending,
  mergeNewer,
  mergeOlderPage,
  newestRealMessageId,
  oldestRealMessageId,
  toUiMessage,
  type UiMessage,
} from '../lib/messages';
import { useWs } from '../context/WsContext';
import { useToast } from '../context/ToastContext';
import type { ChatSummary, Me, Message } from '../types/api';

export function useChatMessages(chatId: number, me: Me) {
  const { status, connectionEpoch, subscribe, onMessage, onUserUpdated, publishTyping } = useWs();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [initialError, setInitialError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const messagesRef = useRef<UiMessage[]>([]);
  const hasMoreRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const loadingInitialRef = useRef(true);
  const lastMarkedRef = useRef<number | null>(null);
  const lastEpochRef = useRef(connectionEpoch);
  const lastTypingSentRef = useRef(0);
  const localCounterRef = useRef(0);

  const applyMessages = useCallback((updater: (previous: UiMessage[]) => UiMessage[]) => {
    const next = updater(messagesRef.current);
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const markReadLatest = useCallback(() => {
    if (document.visibilityState !== 'visible') {
      return;
    }
    const lastId = newestRealMessageId(messagesRef.current);
    if (!lastId || lastMarkedRef.current === lastId) {
      return;
    }
    lastMarkedRef.current = lastId;
    queryClient.setQueryData<ChatSummary[]>(['chats'], (prev) => markChatRead(prev, chatId));
    api.messages.markRead(chatId, lastId).catch(() => {
      // marking read is best-effort
    });
  }, [chatId, queryClient]);

  // Initial history load / chat switch
  useEffect(() => {
    let cancelled = false;
    messagesRef.current = [];
    setMessages([]);
    hasMoreRef.current = false;
    setHasMore(false);
    loadingOlderRef.current = false;
    setLoadingOlder(false);
    loadingInitialRef.current = true;
    setLoadingInitial(true);
    setInitialError(null);
    lastMarkedRef.current = null;
    lastTypingSentRef.current = 0;

    api.messages
      .list(chatId, { limit: 50 })
      .then((page) => {
        if (cancelled) {
          return;
        }
        const list = page.messages.map(toUiMessage);
        messagesRef.current = list;
        setMessages(list);
        hasMoreRef.current = page.hasMore;
        setHasMore(page.hasMore);
        if (newestRealMessageId(list)) {
          markReadLatest();
        }
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        setInitialError(getErrorMessage(error));
      })
      .finally(() => {
        if (!cancelled) {
          loadingInitialRef.current = false;
          setLoadingInitial(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [chatId, reloadNonce, markReadLatest]);

  const handleIncoming = useCallback(
    (incoming: Message) => {
      if (!incoming || incoming.chatId !== chatId) {
        return;
      }
      applyMessages((previous) => applyIncoming(previous, incoming, me.id));
      markReadLatest();
    },
    [chatId, me.id, applyMessages, markReadLatest],
  );

  // Subscribe to both the per-chat topic (raw messages) and user-level message events
  useEffect(() => {
    const unsubscribeUserEvents = onMessage(chatId, handleIncoming);
    const unsubscribeChatTopic = subscribe(`/topic/chats/${chatId}`, (body) => {
      handleIncoming(body as Message);
    });
    return () => {
      unsubscribeUserEvents();
      unsubscribeChatTopic();
    };
  }, [chatId, handleIncoming, onMessage, subscribe]);

  // Catch up on missed messages after reconnect
  useEffect(() => {
    if (connectionEpoch === lastEpochRef.current) {
      return;
    }
    lastEpochRef.current = connectionEpoch;
    if (loadingInitialRef.current) {
      return;
    }
    let cancelled = false;
    const catchUp = async () => {
      try {
        const afterId = newestRealMessageId(messagesRef.current);
        const page =
          afterId !== null
            ? await api.messages.list(chatId, { afterId, limit: 100 })
            : await api.messages.list(chatId, { limit: 50 });
        if (cancelled || page.messages.length === 0) {
          return;
        }
        applyMessages((previous) => mergeNewer(previous, page.messages, me.id));
        markReadLatest();
      } catch {
        // ignore catch-up errors; polling fallback will retry while disconnected
      }
    };
    void catchUp();
    return () => {
      cancelled = true;
    };
  }, [connectionEpoch, chatId, me.id, applyMessages, markReadLatest]);

  // Polling fallback while realtime connection is unavailable
  useEffect(() => {
    if (status === 'connected') {
      return;
    }
    let cancelled = false;
    const timer = window.setInterval(() => {
      if (cancelled || loadingInitialRef.current) {
        return;
      }
      void (async () => {
        try {
          const afterId = newestRealMessageId(messagesRef.current);
          const page =
            afterId !== null
              ? await api.messages.list(chatId, { afterId, limit: 100 })
              : await api.messages.list(chatId, { limit: 50 });
          if (cancelled || page.messages.length === 0) {
            return;
          }
          applyMessages((previous) => mergeNewer(previous, page.messages, me.id));
          markReadLatest();
        } catch {
          // silent polling failure
        }
      })();
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [status, chatId, me.id, applyMessages, markReadLatest]);

  // Mark read when tab becomes visible again
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        markReadLatest();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [markReadLatest]);

  // Keep sender names in sync when displayName changes
  useEffect(() => {
    return onUserUpdated((updated) => {
      applyMessages((previous) =>
        previous.map((item) =>
          item.sender.id === updated.id
            ? { ...item, sender: { ...item.sender, username: updated.username, displayName: updated.displayName } }
            : item,
        ),
      );
    });
  }, [onUserUpdated, applyMessages]);

  useEffect(() => {
    applyMessages((previous) =>
      previous.map((item) =>
        item.sender.id === me.id
          ? { ...item, sender: { ...item.sender, username: me.username, displayName: me.displayName } }
          : item,
      ),
    );
  }, [me.id, me.username, me.displayName, applyMessages]);

  const loadOlder = useCallback(async (): Promise<boolean> => {
    if (loadingOlderRef.current || !hasMoreRef.current) {
      return false;
    }
    const oldestId = oldestRealMessageId(messagesRef.current);
    if (oldestId === null) {
      return false;
    }
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    let added = false;
    try {
      const page = await api.messages.list(chatId, { beforeId: oldestId, limit: 50 });
      const previous = messagesRef.current;
      const next = mergeOlderPage(previous, page.messages);
      added = next !== previous;
      if (added) {
        messagesRef.current = next;
        setMessages(next);
      }
      hasMoreRef.current = page.hasMore;
      setHasMore(page.hasMore);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        toast.error(getErrorMessage(error));
      }
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
    return added;
  }, [chatId, toast]);

  const updateChatPreview = useCallback(
    (saved: Message) => {
      queryClient.setQueryData<ChatSummary[]>(['chats'], (prev) =>
        applyMessageToChats(prev, saved, { currentUserId: me.id, isActivelyViewed: true }),
      );
      markReadLatest();
    },
    [queryClient, me.id, markReadLatest],
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || text.length > 4000) {
        return;
      }
      localCounterRef.current += 1;
      const localId = `local-${Date.now()}-${localCounterRef.current}`;
      const optimistic = createOptimisticMessage(
        localId,
        chatId,
        { id: me.id, username: me.username, displayName: me.displayName },
        text,
      );
      applyMessages((previous) => [...previous, optimistic]);
      publishTyping(chatId, false);
      try {
        const saved = await api.messages.send(chatId, text);
        applyMessages((previous) => applySendSuccess(previous, localId, saved));
        updateChatPreview(saved);
      } catch (error) {
        const message = getErrorMessage(error);
        applyMessages((previous) => markFailed(previous, localId, message));
        if (!(error instanceof ApiError && error.status === 401)) {
          toast.error(message);
        }
      }
    },
    [chatId, me.id, me.username, me.displayName, applyMessages, updateChatPreview, toast, publishTyping],
  );

  const retryMessage = useCallback(
    async (localId: string) => {
      const target = messagesRef.current.find((item) => item.localId === localId && item.status === 'failed');
      if (!target) {
        return;
      }
      applyMessages((previous) => markPending(previous, localId));
      try {
        const saved = await api.messages.send(chatId, target.text);
        applyMessages((previous) => applySendSuccess(previous, localId, saved));
        updateChatPreview(saved);
      } catch (error) {
        const message = getErrorMessage(error);
        applyMessages((previous) => markFailed(previous, localId, message));
        if (!(error instanceof ApiError && error.status === 401)) {
          toast.error(message);
        }
      }
    },
    [chatId, applyMessages, updateChatPreview, toast],
  );

  const notifyTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSentRef.current > 2200) {
      lastTypingSentRef.current = now;
      publishTyping(chatId, true);
    }
  }, [chatId, publishTyping]);

  const stopTyping = useCallback(() => {
    lastTypingSentRef.current = 0;
    publishTyping(chatId, false);
  }, [chatId, publishTyping]);

  return {
    messages,
    loadingInitial,
    loadingOlder,
    hasMore,
    initialError,
    reload: () => setReloadNonce((value) => value + 1),
    loadOlder,
    sendMessage,
    retryMessage,
    markReadLatest,
    notifyTyping,
    stopTyping,
  };
}
