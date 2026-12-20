import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Hash,
  Info,
  RefreshCw,
  Settings2,
  UsersRound,
} from 'lucide-react';
import { api, ApiError, getErrorMessage } from '../lib/api';
import {
  chatDisplayTitle,
  participantsLabel,
  plural,
  toPositiveInt,
  userDisplayName,
} from '../lib/format';
import type { ChatDetails, Me, PresenceEvent, TypingEvent, User } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { useWs } from '../context/WsContext';
import { useChatMessages } from '../hooks/useChatMessages';
import { Avatar } from '../components/Avatar';
import { MessageList } from '../components/MessageList';
import { MessageComposer } from '../components/MessageComposer';
import { ChatInfoModal } from '../components/ChatInfoModal';
import { Spinner } from '../components/Spinner';

export function ChatPage() {
  const params = useParams();
  const chatId = toPositiveInt(params.chatId ?? null);
  const { user } = useAuth();

  if (chatId === null || !user) {
    return (
      <div className="chat-unavailable">
        <div className="empty-illustration empty-illustration-error">
          <AlertCircle size={28} />
        </div>
        <h2>Чат не найден</h2>
        <p>Кажется, такой чат не существует или ссылка повреждена.</p>
        <Link to="/chats" className="btn btn-primary">
          <ArrowLeft size={16} />
          К списку чатов
        </Link>
      </div>
    );
  }

  return <ChatView key={chatId} chatId={chatId} me={user} />;
}

function ChatView({ chatId, me }: { chatId: number; me: Me }) {
  const detailsQuery = useQuery({
    queryKey: ['chat', chatId],
    queryFn: ({ signal }) => api.chats.get(chatId, signal),
    retry: (failureCount, error) => {
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        return false;
      }
      return failureCount < 1;
    },
  });

  if (detailsQuery.isPending) {
    return (
      <div className="chat-page">
        <header className="chat-header chat-header-skeleton">
          <span className="skeleton skeleton-avatar skeleton-avatar-lg" />
          <div className="chat-header-skeleton-lines">
            <span className="skeleton skeleton-line skeleton-line-short" />
            <span className="skeleton skeleton-line skeleton-line-tiny" />
          </div>
        </header>
        <div className="messages-state">
          <Spinner size={22} />
          <span>Открываем чат…</span>
        </div>
      </div>
    );
  }

  if (detailsQuery.isError) {
    const error = detailsQuery.error;
    const status = error instanceof ApiError ? error.status : 0;
    const notFound = status === 404;
    const forbidden = status === 403;
    return (
      <div className="chat-unavailable">
        <div className="empty-illustration empty-illustration-error">
          <AlertCircle size={28} />
        </div>
        <h2>{notFound ? 'Чат не найден' : forbidden ? 'Нет доступа к чату' : 'Не удалось открыть чат'}</h2>
        <p>
          {notFound
            ? 'Возможно, чат был удалён или ссылка устарела.'
            : forbidden
              ? 'Возможно, вас удалили из этого чата или чат был удалён.'
              : getErrorMessage(error)}
        </p>
        <div className="chat-unavailable-actions">
          <Link to="/chats" className="btn btn-primary">
            <ArrowLeft size={16} />
            К списку чатов
          </Link>
          {!notFound && !forbidden && (
            <button type="button" className="btn btn-ghost" onClick={() => void detailsQuery.refetch()}>
              <RefreshCw size={15} />
              Повторить
            </button>
          )}
        </div>
      </div>
    );
  }

  return <ChatConversation chatId={chatId} me={me} details={detailsQuery.data} />;
}

function ChatConversation({ chatId, me, details }: { chatId: number; me: Me; details: ChatDetails }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { connectionEpoch, subscribe, setActiveChatId, onUserUpdated } = useWs();
  const [infoOpen, setInfoOpen] = useState(false);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(() => new Set());
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const typingTimersRef = useRef<Map<string, number>>(new Map());

  const {
    messages,
    loadingInitial,
    loadingOlder,
    hasMore,
    initialError,
    reload,
    loadOlder,
    sendMessage,
    retryMessage,
    notifyTyping,
    stopTyping,
  } = useChatMessages(chatId, me);

  const presenceQuery = useQuery({
    queryKey: ['presence', chatId],
    queryFn: ({ signal }) => api.chats.presence(chatId, signal),
    staleTime: 0,
    retry: false,
  });

  useEffect(() => {
    setActiveChatId(chatId);
    return () => setActiveChatId(null);
  }, [chatId, setActiveChatId]);

  useEffect(() => {
    if (presenceQuery.data) {
      setOnlineIds(new Set(presenceQuery.data));
    }
  }, [presenceQuery.data]);

  useEffect(() => {
    return subscribe(`/topic/chats/${chatId}/presence`, (body) => {
      const event = body as PresenceEvent;
      if (!event || !event.userId) {
        return;
      }
      setOnlineIds((previous) => {
        const next = new Set(previous);
        if (event.online) {
          next.add(event.userId);
        } else {
          next.delete(event.userId);
        }
        return next;
      });
    });
  }, [chatId, subscribe]);

  useEffect(() => {
    if (connectionEpoch > 0) {
      void presenceQuery.refetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionEpoch]);

  useEffect(() => {
    return subscribe(`/topic/chats/${chatId}/typing`, (body) => {
      const event = body as TypingEvent;
      if (!event || !event.userId || event.userId === me.id) {
        return;
      }
      const existing = typingTimersRef.current.get(event.userId);
      if (existing) {
        window.clearTimeout(existing);
      }
      if (event.typing) {
        setTypingUsers((previous) => ({
          ...previous,
          [event.userId]: event.displayName || 'Кто-то',
        }));
        const timer = window.setTimeout(() => {
          typingTimersRef.current.delete(event.userId);
          setTypingUsers((previous) => {
            const next = { ...previous };
            delete next[event.userId];
            return next;
          });
        }, 4500);
        typingTimersRef.current.set(event.userId, timer);
      } else {
        typingTimersRef.current.delete(event.userId);
        setTypingUsers((previous) => {
          const next = { ...previous };
          delete next[event.userId];
          return next;
        });
      }
    });
  }, [chatId, me.id, subscribe]);

  useEffect(() => {
    const timers = typingTimersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, [chatId]);

  useEffect(() => {
    return onUserUpdated((updated: User) => {
      setTypingUsers((previous) => {
        if (!(updated.id in previous)) {
          return previous;
        }
        return { ...previous, [updated.id]: userDisplayName(updated) };
      });
    });
  }, [onUserUpdated]);

  const title = chatDisplayTitle(details);
  const type = details.type;
  const peerOnline = type === 'PRIVATE' && details.peer ? onlineIds.has(details.peer.id) : false;

  const typingSubtitle = useMemo(() => {
    const entries = Object.entries(typingUsers);
    if (entries.length === 1) {
      return `${entries[0][1]} печатает…`;
    }
    if (entries.length > 1) {
      return `${entries[0][1]} и ещё ${entries.length - 1} ${plural(entries.length - 1, ['человек', 'человека', 'человек'])} печатают…`;
    }
    return null;
  }, [typingUsers]);

  let subtitle: string;
  if (type === 'PRIVATE') {
    subtitle = peerOnline ? 'в сети' : 'не в сети';
  } else {
    const onlineCount = details.members.filter((member) => onlineIds.has(member.userId)).length;
    subtitle = `${participantsLabel(details.members.length)}${onlineCount > 0 ? ` · ${onlineCount} в сети` : ''}`;
  }

  const handleOpenInfo = () => {
    setInfoOpen(true);
  };

  const handleRefreshAndOpenChats = () => {
    void queryClient.invalidateQueries({ queryKey: ['chats'] });
    navigate('/chats');
  };

  return (
    <div className="chat-page">
      <header className="chat-header">
        <button
          type="button"
          className="icon-btn chat-back-btn"
          onClick={handleRefreshAndOpenChats}
          aria-label="К списку чатов"
          title="К списку чатов"
        >
          <ArrowLeft size={20} />
        </button>

        {type === 'ROOM' ? (
          <Avatar name={title} seed={`room-${chatId}`} size="md" variant="room" icon={<Hash size={20} strokeWidth={2.3} />} />
        ) : type === 'GROUP' ? (
          <Avatar
            name={title}
            seed={`group-${chatId}`}
            size="md"
            variant="group"
            icon={<UsersRound size={20} strokeWidth={2.2} />}
          />
        ) : (
          <Avatar name={userDisplayName(details.peer)} seed={details.peer?.id} size="md" online={peerOnline} />
        )}

        <div className="chat-header-text">
          <h1 className="chat-header-title" title={title}>
            {title}
          </h1>
          {typingSubtitle ? (
            <div className="chat-header-subtitle is-typing">
              <span className="typing-dots" aria-hidden>
                <span />
                <span />
                <span />
              </span>
              {typingSubtitle}
            </div>
          ) : type === 'PRIVATE' ? (
            <div className={`chat-header-subtitle ${peerOnline ? 'is-online' : ''}`}>
              <span className="presence-dot" />
              {subtitle}
            </div>
          ) : (
            <div className="chat-header-subtitle">{subtitle}</div>
          )}
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm chat-header-action"
          onClick={handleOpenInfo}
          title={type === 'PRIVATE' ? 'Информация о чате' : 'Настройки чата и участники'}
        >
          {type === 'PRIVATE' ? <Info size={17} /> : <Settings2 size={17} />}
          <span className="chat-header-action-label">{type === 'PRIVATE' ? 'Информация' : 'Настройки'}</span>
        </button>
      </header>

      {details.banned && (
        <div className="chat-banned-strip">
          <AlertCircle size={15} />
          Вы забанены в этом чате — отправка сообщений недоступна.
        </div>
      )}

      <MessageList
        key={chatId}
        messages={messages}
        meId={me.id}
        chatTitle={title}
        loadingInitial={loadingInitial}
        loadingOlder={loadingOlder}
        hasMore={hasMore}
        initialError={initialError}
        onRetryLoad={reload}
        onLoadOlder={loadOlder}
        onRetrySend={(localId) => void retryMessage(localId)}
      />

      <MessageComposer
        key={`composer-${chatId}`}
        onSend={(text) => void sendMessage(text)}
        onTyping={notifyTyping}
        onStopTyping={stopTyping}
        disabled={loadingInitial && !initialError}
        banned={details.banned}
      />

      <ChatInfoModal chatId={chatId} open={infoOpen} onClose={() => setInfoOpen(false)} onlineIds={onlineIds} />
    </div>
  );
}
