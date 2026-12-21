import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowDown, Clock, MessageCircleDashed, RefreshCw } from 'lucide-react';
import { groupMessages, type MessageItem } from '../lib/messages';
import { formatDateTimeTitle, formatTime, userDisplayName } from '../lib/format';
import { Avatar } from './Avatar';
import { Spinner } from './Spinner';
import type { UiMessage } from '../lib/messages';

interface MessageListProps {
  messages: UiMessage[];
  meId: string;
  showAuthors?: boolean;
  loadingInitial: boolean;
  loadingOlder: boolean;
  hasMore: boolean;
  initialError: string | null;
  onRetryLoad: () => void;
  onLoadOlder: () => Promise<boolean>;
  onRetrySend: (localId: string) => void;
}

function MessageBubble({
  item,
  showAuthors,
  onRetrySend,
}: {
  item: MessageItem;
  showAuthors: boolean;
  onRetrySend: (localId: string) => void;
}) {
  const { message, own, showAuthor, isGroupStart, isGroupEnd } = item;
  const failed = message.status === 'failed';
  const pending = message.status === 'pending';
  return (
    <div
      className={[
        'message-row',
        own ? 'own' : 'other',
        isGroupStart ? 'group-start' : 'group-continue',
        isGroupEnd ? 'group-end' : 'group-middle',
        pending ? 'is-pending' : '',
        failed ? 'is-failed' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {!own && (
        <div className="message-avatar-slot">
          {isGroupEnd ? (
            <Avatar name={userDisplayName(message.sender)} seed={message.sender.id} size="sm" />
          ) : null}
        </div>
      )}
      <div className="message-column">
        {showAuthors && showAuthor && <div className="message-author">{userDisplayName(message.sender)}</div>}
        <div className="message-bubble" title={formatDateTimeTitle(message.createdAt)}>
          <span className="message-text">{message.text}</span>
          <span className="message-meta">
            <span className="message-time">{formatTime(message.createdAt)}</span>
            {own && pending && <Clock size={12} className="message-status-icon" aria-label="Отправляется" />}
            {own && failed && <AlertCircle size={13} className="message-status-icon is-error" aria-label="Ошибка отправки" />}
          </span>
        </div>
        {own && failed && message.localId && (
          <div className="message-failed-row">
            <span>Не отправлено{message.error ? `: ${message.error}` : ''}</span>
            <button
              type="button"
              className="message-retry-btn"
              onClick={() => onRetrySend(message.localId as string)}
            >
              <RefreshCw size={12} />
              Повторить
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function MessageList({
  messages,
  meId,
  showAuthors = true,
  loadingInitial,
  loadingOlder,
  hasMore,
  initialError,
  onRetryLoad,
  onLoadOlder,
  onRetrySend,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showJump, setShowJump] = useState(false);
  const nearBottomRef = useRef(true);
  const initialScrolledRef = useRef(false);
  const lastMessageKeyRef = useRef<string | null>(null);
  const lastStatusRef = useRef<UiMessage['status'] | null>(null);
  const prependInfoRef = useRef<{ anchor: HTMLElement; top: number; oldestKey: string } | null>(null);
  const requestingOlderRef = useRef(false);

  const items = useMemo(() => groupMessages(messages, meId), [messages, meId]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const element = containerRef.current;
    if (!element) {
      return;
    }
    if (behavior === 'smooth') {
      element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
    } else {
      element.scrollTop = element.scrollHeight;
    }
    nearBottomRef.current = true;
    setShowJump(false);
  }, []);

  const requestOlder = useCallback(() => {
    const element = containerRef.current;
    const oldest = messages[0];
    const anchor = element?.querySelector<HTMLElement>('.message-row');
    if (
      !element ||
      !anchor ||
      !oldest ||
      loadingOlder ||
      requestingOlderRef.current ||
      !hasMore ||
      loadingInitial ||
      initialError
    ) {
      return;
    }
    requestingOlderRef.current = true;
    prependInfoRef.current = {
      anchor,
      top: anchor.getBoundingClientRect().top,
      oldestKey: oldest.localId ?? `m-${oldest.id}`,
    };
    void onLoadOlder().then((added) => {
      requestingOlderRef.current = false;
      if (!added) {
        prependInfoRef.current = null;
      }
    });
  }, [messages, loadingOlder, hasMore, loadingInitial, initialError, onLoadOlder]);

  useLayoutEffect(() => {
    if (!loadingOlder) {
      requestingOlderRef.current = false;
    }
  }, [loadingOlder]);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const currentOldestKey =
      messages.length > 0 ? (messages[0].localId ?? `m-${messages[0].id}`) : null;

    if (prependInfoRef.current && currentOldestKey !== prependInfoRef.current.oldestKey) {
      const info = prependInfoRef.current;
      prependInfoRef.current = null;
      if (info.anchor.isConnected) {
        const shift = info.anchor.getBoundingClientRect().top - info.top;
        element.scrollTop += shift;
      }
      return;
    }

    if (initialError) {
      return;
    }

    if (loadingInitial) {
      return;
    }

    const last = messages.length > 0 ? messages[messages.length - 1] : null;
    const lastKey = last ? (last.localId ?? `m-${last.id}`) : null;

    if (!initialScrolledRef.current) {
      initialScrolledRef.current = true;
      lastMessageKeyRef.current = lastKey;
      lastStatusRef.current = last?.status ?? null;
      if (last) {
        scrollToBottom('auto');
      }
      return;
    }

    const lastStatus = last?.status ?? null;
    if (lastKey !== lastMessageKeyRef.current) {
      const isOwn = last?.sender.id === meId;
      if (last && (nearBottomRef.current || isOwn)) {
        scrollToBottom('smooth');
      } else if (last) {
        setShowJump(true);
      }
      lastMessageKeyRef.current = lastKey;
    } else if (
      last &&
      last.status === 'failed' &&
      lastStatusRef.current !== 'failed' &&
      nearBottomRef.current
    ) {
      scrollToBottom('auto');
    }
    lastStatusRef.current = lastStatus;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, loadingInitial, initialError, meId, scrollToBottom]);

  const handleScroll = () => {
    const element = containerRef.current;
    if (!element) {
      return;
    }
    const distanceFromBottom = element.scrollHeight - element.scrollTop - element.clientHeight;
    nearBottomRef.current = distanceFromBottom < 150;
    if (nearBottomRef.current && showJump) {
      setShowJump(false);
    }

    if (element.scrollTop < 90) {
      requestOlder();
    }
  };

  if (loadingInitial) {
    return (
      <div className="messages-scroll messages-loading" ref={containerRef}>
        <div className="messages-inner">
          <div className="message-skeleton-row other">
            <span className="skeleton skeleton-avatar" />
            <span className="skeleton skeleton-bubble" />
          </div>
          <div className="message-skeleton-row own">
            <span className="skeleton skeleton-bubble skeleton-bubble-own" />
          </div>
          <div className="message-skeleton-row other">
            <span className="skeleton skeleton-avatar" />
            <span className="skeleton skeleton-bubble skeleton-bubble-wide" />
          </div>
          <div className="message-skeleton-row own">
            <span className="skeleton skeleton-bubble" />
          </div>
        </div>
      </div>
    );
  }

  if (initialError) {
    return (
      <div className="messages-state">
        <div className="empty-illustration empty-illustration-error">
          <AlertCircle size={24} />
        </div>
        <h3>Не удалось загрузить сообщения</h3>
        <p>{initialError}</p>
        <button type="button" className="btn btn-primary" onClick={onRetryLoad}>
          <RefreshCw size={15} />
          Повторить
        </button>
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="messages-state">
        <div className="empty-illustration">
          <MessageCircleDashed size={24} />
        </div>
        <h3>Сообщений пока нет</h3>
        <p>Напишите первое сообщение в этот чат.</p>
      </div>
    );
  }

  return (
    <div className="messages-wrap">
      <div className="messages-scroll" ref={containerRef} onScroll={handleScroll}>
        <div className="messages-inner">
          <div className="history-edge">
            {loadingOlder ? (
              <span className="history-loader">
                <Spinner size={15} />
                Загружаем историю…
              </span>
            ) : hasMore ? (
              <button type="button" className="history-more-btn" onClick={requestOlder}>
                Загрузить более ранние сообщения
              </button>
            ) : (
              <span className="history-hint">Начало истории</span>
            )}
          </div>

          {items.map((item) =>
            item.kind === 'date' ? (
              <div key={item.key} className="date-separator">
                <span>{item.label}</span>
              </div>
            ) : (
              <MessageBubble key={item.key} item={item} showAuthors={showAuthors} onRetrySend={onRetrySend} />
            ),
          )}
        </div>
      </div>

      {showJump && (
        <button
          type="button"
          className="jump-to-bottom"
          onClick={() => {
            scrollToBottom('smooth');
          }}
        >
          <ArrowDown size={15} />
          Новые сообщения
        </button>
      )}
    </div>
  );
}