import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Client, ReconnectionTimeMode, type StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import type {
  ChatDeletedPayload,
  ChatDetails,
  ChatSummary,
  Message,
  User,
  WsEvent,
} from '../types/api';
import {
  applyMessageToChats,
  removeChatFromList,
  updateUserInChatDetails,
  updateUserInChats,
  upsertChat,
} from '../lib/chatCache';

export type WsStatus = 'connecting' | 'connected' | 'disconnected';

interface SubEntry {
  handlers: Set<(body: unknown) => void>;
  subscription: StompSubscription | null;
}

interface WsContextValue {
  status: WsStatus;
  connectionEpoch: number;
  subscribe: (destination: string, handler: (body: unknown) => void) => () => void;
  onMessage: (chatId: number, handler: (message: Message) => void) => () => void;
  onUserUpdated: (handler: (user: User) => void) => () => void;
  publishTyping: (chatId: number, typing?: boolean) => void;
  setActiveChatId: (chatId: number | null) => void;
  expectOwnRemoval: (chatId: number) => void;
  cancelOwnRemoval: (chatId: number) => void;
}

const WsContext = createContext<WsContextValue | null>(null);

const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;

export function WsProvider({ children }: { children: ReactNode }) {
  const { user, applyUser } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();

  const [status, setStatus] = useState<WsStatus>('disconnected');
  const [connectionEpoch, setConnectionEpoch] = useState(0);

  const clientRef = useRef<Client | null>(null);
  const subsRef = useRef<Map<string, SubEntry>>(new Map());
  const activeChatIdRef = useRef<number | null>(null);
  const messageListenersRef = useRef<Map<number, Set<(message: Message) => void>>>(new Map());
  const userUpdatedListenersRef = useRef<Set<(user: User) => void>>(new Set());
  const ownRemovalsRef = useRef<Set<number>>(new Set());
  const userRef = useRef(user);
  userRef.current = user;
  const applyUserRef = useRef(applyUser);
  applyUserRef.current = applyUser;

  const dispatchFrame = useCallback((destination: string, rawBody: string) => {
    const entry = subsRef.current.get(destination);
    if (!entry || entry.handlers.size === 0) {
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return;
    }
    Array.from(entry.handlers).forEach((handler) => {
      try {
        handler(parsed);
      } catch (error) {
        console.error('WS handler error', error);
      }
    });
  }, []);

  const dispatchFrameRef = useRef(dispatchFrame);
  dispatchFrameRef.current = dispatchFrame;

  const resubscribeAll = useCallback(() => {
    const client = clientRef.current;
    if (!client || !client.connected) {
      return;
    }
    subsRef.current.forEach((entry, destination) => {
      if (entry.handlers.size === 0) {
        return;
      }
      try {
        entry.subscription?.unsubscribe();
      } catch {
        // old subscription may already be gone
      }
      entry.subscription = client.subscribe(destination, (frame) => {
        dispatchFrameRef.current(destination, frame.body);
      });
    });
  }, []);

  const subscribe = useCallback((destination: string, handler: (body: unknown) => void) => {
    let entry = subsRef.current.get(destination);
    if (!entry) {
      entry = { handlers: new Set(), subscription: null };
      subsRef.current.set(destination, entry);
    }
    entry.handlers.add(handler);

    const client = clientRef.current;
    if (client?.connected && !entry.subscription) {
      entry.subscription = client.subscribe(destination, (frame) => {
        dispatchFrameRef.current(destination, frame.body);
      });
    }

    return () => {
      const current = subsRef.current.get(destination);
      if (!current) {
        return;
      }
      current.handlers.delete(handler);
      if (current.handlers.size === 0) {
        try {
          current.subscription?.unsubscribe();
        } catch {
          // ignore
        }
        subsRef.current.delete(destination);
      }
    };
  }, []);

  const handleUserEvent = useCallback(
    (raw: unknown) => {
      const event = raw as WsEvent;
      const me = userRef.current;
      if (!me || !event || typeof event.type !== 'string') {
        return;
      }

      switch (event.type) {
        case 'MESSAGE_CREATED': {
          const message = event.payload as Message;
          if (!message || typeof message.chatId !== 'number') {
            return;
          }
          const activelyViewed =
            activeChatIdRef.current === message.chatId && document.visibilityState === 'visible';
          queryClient.setQueryData<ChatSummary[]>(['chats'], (prev) =>
            applyMessageToChats(prev, message, { currentUserId: me.id, isActivelyViewed: activelyViewed }),
          );
          messageListenersRef.current.get(message.chatId)?.forEach((listener) => listener(message));
          break;
        }
        case 'CHAT_UPDATED': {
          const summary = event.payload as ChatSummary;
          if (!summary || typeof summary.id !== 'number') {
            return;
          }
          queryClient.setQueryData<ChatSummary[]>(['chats'], (prev) => upsertChat(prev, summary));
          queryClient.invalidateQueries({ queryKey: ['chat', summary.id] });
          queryClient.invalidateQueries({ queryKey: ['bans', summary.id] });
          queryClient.invalidateQueries({ queryKey: ['rooms'] });
          break;
        }
        case 'CHAT_DELETED': {
          const payload = event.payload as ChatDeletedPayload;
          if (!payload || typeof payload.chatId !== 'number') {
            return;
          }
          const ownRemoval = ownRemovalsRef.current.delete(payload.chatId);
          if (ownRemoval) {
            break;
          }
          const existing = queryClient.getQueryData<ChatSummary[]>(['chats']);
          const known =
            existing !== undefined
              ? existing.some((chat) => chat.id === payload.chatId)
              : activeChatIdRef.current === payload.chatId;
          queryClient.setQueryData<ChatSummary[]>(['chats'], (prev) =>
            removeChatFromList(prev, payload.chatId),
          );
          queryClient.removeQueries({ queryKey: ['chat', payload.chatId] });
          queryClient.removeQueries({ queryKey: ['bans', payload.chatId] });
          queryClient.invalidateQueries({ queryKey: ['rooms'] });
          if (activeChatIdRef.current === payload.chatId) {
            activeChatIdRef.current = null;
            navigate('/chats', { replace: true });
          }
          if (known) {
            if (payload.reason === 'KICKED') {
              toast.toast('Вас удалили из чата', 'warning');
            } else if (payload.reason === 'LEFT') {
              toast.toast('Вы вышли из чата', 'info');
            } else {
              toast.toast('Чат был удалён', 'info');
            }
          }
          break;
        }
        case 'USER_UPDATED': {
          const updated = event.payload as User;
          if (!updated || !updated.id) {
            return;
          }
          if (updated.id === me.id) {
            applyUserRef.current({ ...me, username: updated.username, displayName: updated.displayName });
          }
          queryClient.setQueryData<ChatSummary[]>(['chats'], (prev) => updateUserInChats(prev, updated));
          queryClient.setQueriesData<ChatDetails>({ queryKey: ['chat'] }, (prev) =>
            updateUserInChatDetails(prev, updated),
          );
          userUpdatedListenersRef.current.forEach((listener) => listener(updated));
          break;
        }
        default:
          break;
      }
    },
    [navigate, queryClient, toast],
  );

  const handleUserEventRef = useRef(handleUserEvent);
  handleUserEventRef.current = handleUserEvent;

  useEffect(() => {
    if (!user) {
      return;
    }
    const destination = `/topic/users/${user.id}`;
    const entry: SubEntry = {
      handlers: new Set([(body) => handleUserEventRef.current(body)]),
      subscription: null,
    };
    subsRef.current.set(destination, entry);
    return () => {
      const current = subsRef.current.get(destination);
      if (current === entry) {
        try {
          entry.subscription?.unsubscribe();
        } catch {
          // ignore
        }
        subsRef.current.delete(destination);
      }
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      setStatus('disconnected');
      return;
    }
    let disposed = false;
    let hadConnected = false;

    const client = new Client({
      webSocketFactory: () => new SockJS('/ws'),
      reconnectDelay: INITIAL_RECONNECT_DELAY,
      maxReconnectDelay: MAX_RECONNECT_DELAY,
      reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: () => undefined,
    });

    client.onConnect = () => {
      if (disposed) {
        return;
      }
      setStatus('connected');
      setConnectionEpoch((epoch) => epoch + 1);
      resubscribeAll();
      if (hadConnected) {
        queryClient.invalidateQueries({ queryKey: ['chats'] });
        queryClient.invalidateQueries({ queryKey: ['rooms'] });
      }
      hadConnected = true;
    };

    client.onStompError = (frame) => {
      console.warn('STOMP error:', frame.headers.message ?? frame.body);
    };

    client.onWebSocketClose = () => {
      subsRef.current.forEach((entry) => {
        entry.subscription = null;
      });
      if (disposed) {
        return;
      }
      setStatus('disconnected');
    };

    clientRef.current = client;
    setStatus('connecting');
    client.activate();

    return () => {
      disposed = true;
      clientRef.current = null;
      subsRef.current.forEach((entry) => {
        entry.subscription = null;
      });
      setStatus('disconnected');
      void client.deactivate();
    };
  }, [user?.id, queryClient, resubscribeAll]);

  const onMessage = useCallback((chatId: number, handler: (message: Message) => void) => {
    let set = messageListenersRef.current.get(chatId);
    if (!set) {
      set = new Set();
      messageListenersRef.current.set(chatId, set);
    }
    set.add(handler);
    return () => {
      const current = messageListenersRef.current.get(chatId);
      if (!current) {
        return;
      }
      current.delete(handler);
      if (current.size === 0) {
        messageListenersRef.current.delete(chatId);
      }
    };
  }, []);

  const onUserUpdated = useCallback((handler: (updated: User) => void) => {
    userUpdatedListenersRef.current.add(handler);
    return () => {
      userUpdatedListenersRef.current.delete(handler);
    };
  }, []);

  const publishTyping = useCallback((chatId: number, typing = true) => {
    const client = clientRef.current;
    if (!client || !client.connected) {
      return;
    }
    try {
      client.publish({
        destination: `/app/chats/${chatId}/typing`,
        body: JSON.stringify({ typing }),
      });
    } catch {
      // ignore typing failures
    }
  }, []);

  const setActiveChatId = useCallback((chatId: number | null) => {
    activeChatIdRef.current = chatId;
  }, []);

  const expectOwnRemoval = useCallback((chatId: number) => {
    ownRemovalsRef.current.add(chatId);
  }, []);

  const cancelOwnRemoval = useCallback((chatId: number) => {
    ownRemovalsRef.current.delete(chatId);
  }, []);

  const value = useMemo<WsContextValue>(
    () => ({
      status,
      connectionEpoch,
      subscribe,
      onMessage,
      onUserUpdated,
      publishTyping,
      setActiveChatId,
      expectOwnRemoval,
      cancelOwnRemoval,
    }),
    [
      status,
      connectionEpoch,
      subscribe,
      onMessage,
      onUserUpdated,
      publishTyping,
      setActiveChatId,
      expectOwnRemoval,
      cancelOwnRemoval,
    ],
  );

  return <WsContext.Provider value={value}>{children}</WsContext.Provider>;
}

export function useWs(): WsContextValue {
  const context = useContext(WsContext);
  if (!context) {
    throw new Error('useWs must be used within WsProvider');
  }
  return context;
}
