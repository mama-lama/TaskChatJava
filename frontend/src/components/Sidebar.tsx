import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronRight,
  Compass,
  DoorOpen,
  Hash,
  MessagesSquare,
  Plus,
  RefreshCw,
  Search,
  UsersRound,
  UserRoundPlus,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import {
  chatDisplayTitle,
  chatPreviewText,
  formatDateTimeTitle,
  formatShortDate,
  userDisplayName,
} from '../lib/format';
import type { ChatSummary } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { useWs } from '../context/WsContext';
import { Avatar } from './Avatar';
import { Logo } from './Logo';
import { ProfileModal } from './ProfileModal';
import { NewGroupModal, NewPrivateModal, NewRoomModal } from './CreateModals';
import { ThemeCycleButton } from './ThemeSwitcher';
import { Spinner } from './Spinner';

function ChatItem({ chat, meId }: { chat: ChatSummary; meId: string }) {
  const title = chatDisplayTitle(chat);
  const preview = chatPreviewText(chat, meId);
  const time = chat.lastMessage ? formatShortDate(chat.lastMessage.createdAt) : '';
  const unread = chat.unreadCount;

  let avatar;
  if (chat.type === 'ROOM') {
    avatar = <Avatar name={title} seed={`room-${chat.id}`} size="md" variant="room" icon={<Hash size={19} strokeWidth={2.3} />} />;
  } else if (chat.type === 'GROUP') {
    avatar = <Avatar name={title} seed={`group-${chat.id}`} size="md" variant="group" icon={<UsersRound size={19} strokeWidth={2.2} />} />;
  } else {
    avatar = <Avatar name={userDisplayName(chat.peer)} seed={chat.peer?.id ?? `chat-${chat.id}`} size="md" />;
  }

  return (
    <NavLink
      to={`/chats/${chat.id}`}
      className={({ isActive }) => `chat-item ${isActive ? 'is-active' : ''} ${unread > 0 ? 'has-unread' : ''}`}
      title={time ? formatDateTimeTitle(chat.lastMessage?.createdAt ?? chat.createdAt) : undefined}
    >
      <div className="chat-item-avatar">{avatar}</div>
      <div className="chat-item-body">
        <div className="chat-item-top">
          <span className="chat-item-title">{title}</span>
          {time && <span className="chat-item-time">{time}</span>}
        </div>
        <div className="chat-item-bottom">
          <span className="chat-item-preview">{preview}</span>
          {unread > 0 && <span className="unread-badge">{unread > 99 ? '99+' : unread}</span>}
        </div>
      </div>
    </NavLink>
  );
}

export function Sidebar() {
  const { user } = useAuth();
  const { status } = useWs();
  const navigate = useNavigate();

  const [filter, setFilter] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [privateOpen, setPrivateOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [roomOpen, setRoomOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const chatsQuery = useQuery({
    queryKey: ['chats'],
    queryFn: ({ signal }) => api.chats.list(signal),
    refetchInterval: (query) => {
      if (status === 'connected') {
        return false;
      }
      return query.state.data ? 15_000 : false;
    },
  });

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const handlePointer = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const chats = chatsQuery.data ?? [];
  const meId = user?.id ?? '';
  const normalizedFilter = filter.trim().toLowerCase();

  const { rooms, others, totalFiltered } = useMemo(() => {
    const matches = (chat: ChatSummary) => {
      if (!normalizedFilter) {
        return true;
      }
      const title = chatDisplayTitle(chat).toLowerCase();
      const preview = chatPreviewText(chat, meId).toLowerCase();
      const peerName = chat.peer ? `${chat.peer.displayName} ${chat.peer.username}`.toLowerCase() : '';
      return title.includes(normalizedFilter) || preview.includes(normalizedFilter) || peerName.includes(normalizedFilter);
    };
    const filtered = chats.filter(matches);
    return {
      rooms: filtered.filter((chat) => chat.type === 'ROOM'),
      others: filtered.filter((chat) => chat.type !== 'ROOM'),
      totalFiltered: filtered.length,
    };
  }, [chats, normalizedFilter, meId]);

  const openFromMenu = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  const totalChats = chats.length;

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <Logo />
        <div className="sidebar-top-actions" ref={menuRef}>
          <span
            className={`ws-dot ws-dot-${status}`}
            title={
              status === 'connected'
                ? 'Онлайн-обновления подключены'
                : status === 'connecting'
                  ? 'Подключение…'
                  : 'Нет соединения — сообщения обновляются с задержкой'
            }
          />
          <div className="menu-anchor">
            <button
              type="button"
              className={`icon-btn icon-btn-accent ${menuOpen ? 'is-active' : ''}`}
              onClick={() => setMenuOpen((value) => !value)}
              aria-label="Создать чат или комнату"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              title="Создать"
            >
              <Plus size={20} />
            </button>
            {menuOpen && (
              <div className="dropdown-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => openFromMenu(() => setPrivateOpen(true))}
                >
                  <UserRoundPlus size={17} />
                  <span>
                    <strong>Личный чат</strong>
                    <small>Переписка один на один</small>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => openFromMenu(() => setGroupOpen(true))}
                >
                  <UsersRound size={17} />
                  <span>
                    <strong>Новая группа</strong>
                    <small>Закрытый чат для своих</small>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => openFromMenu(() => setRoomOpen(true))}
                >
                  <DoorOpen size={17} />
                  <span>
                    <strong>Новая комната</strong>
                    <small>Публичное пространство</small>
                  </span>
                </button>
                <div className="dropdown-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => openFromMenu(() => navigate('/rooms'))}
                >
                  <Compass size={17} />
                  <span>
                    <strong>Каталог комнат</strong>
                    <small>Найти комнату по душе</small>
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="sidebar-search">
        <div className="search-field">
          <Search size={16} className="search-field-icon" aria-hidden />
          <input
            type="text"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Поиск по чатам"
            aria-label="Поиск по чатам"
          />
          {filter && (
            <button type="button" className="search-field-clear" onClick={() => setFilter('')} aria-label="Очистить поиск">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <NavLink to="/rooms" className={({ isActive }) => `sidebar-nav-link ${isActive ? 'is-active' : ''}`}>
        <span className="sidebar-nav-icon">
          <Compass size={18} />
        </span>
        <span className="sidebar-nav-text">
          <span>Каталог комнат</span>
          <small>Публичные комнаты TaskChat</small>
        </span>
        <ChevronRight size={16} className="sidebar-nav-arrow" />
      </NavLink>

      <div className="sidebar-scroll">
        {chatsQuery.isPending && (
          <div className="chat-list-skeletons" aria-label="Загрузка чатов">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="chat-skeleton">
                <span className="skeleton skeleton-avatar" />
                <span className="chat-skeleton-lines">
                  <span className="skeleton skeleton-line skeleton-line-short" />
                  <span className="skeleton skeleton-line" />
                </span>
              </div>
            ))}
          </div>
        )}

        {chatsQuery.isError && (
          <div className="sidebar-message">
            <p>{getErrorMessage(chatsQuery.error)}</p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void chatsQuery.refetch()}>
              <RefreshCw size={14} />
              Повторить
            </button>
          </div>
        )}

        {!chatsQuery.isPending && !chatsQuery.isError && totalChats === 0 && (
          <div className="sidebar-empty">
            <div className="empty-illustration">
              <MessagesSquare size={26} />
            </div>
            <h3>Пока ни одного чата</h3>
            <p>Начните личную переписку, создайте группу или загляните в каталог комнат.</p>
            <div className="sidebar-empty-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setPrivateOpen(true)}>
                <UserRoundPlus size={15} />
                Личный чат
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/rooms')}>
                <Compass size={15} />
                Комнаты
              </button>
            </div>
          </div>
        )}

        {!chatsQuery.isPending && !chatsQuery.isError && totalChats > 0 && totalFiltered === 0 && (
          <div className="sidebar-message">
            <p>По запросу «{filter.trim()}» ничего не нашлось</p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilter('')}>
              Сбросить поиск
            </button>
          </div>
        )}

        {rooms.length > 0 && (
          <section className="chat-section" aria-label="Мои комнаты">
            <div className="chat-section-title">
              <span>
                <Hash size={13} />
                Мои комнаты
              </span>
              <span className="chat-section-count">{rooms.length}</span>
            </div>
            <div className="chat-list">
              {rooms.map((chat) => (
                <ChatItem key={chat.id} chat={chat} meId={meId} />
              ))}
            </div>
          </section>
        )}

        {others.length > 0 && (
          <section className="chat-section" aria-label="Личные чаты и группы">
            <div className="chat-section-title">
              <span>
                <MessagesSquare size={13} />
                Чаты и группы
              </span>
              <span className="chat-section-count">{others.length}</span>
            </div>
            <div className="chat-list">
              {others.map((chat) => (
                <ChatItem key={chat.id} chat={chat} meId={meId} />
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="sidebar-footer">
        {user && (
          <button type="button" className="profile-chip" onClick={() => setProfileOpen(true)} title="Открыть профиль">
            <Avatar name={userDisplayName(user)} seed={user.id} size="sm" />
            <span className="profile-chip-text">
              <strong>{userDisplayName(user)}</strong>
              <small>@{user.username}</small>
            </span>
            {chatsQuery.isFetching && status !== 'connected' ? (
              <Spinner size={14} />
            ) : (
              <ChevronRight size={16} className="profile-chip-arrow" />
            )}
          </button>
        )}
        <ThemeCycleButton />
      </div>

      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <NewPrivateModal open={privateOpen} onClose={() => setPrivateOpen(false)} />
      <NewGroupModal open={groupOpen} onClose={() => setGroupOpen(false)} />
      <NewRoomModal open={roomOpen} onClose={() => setRoomOpen(false)} />
    </aside>
  );
}
