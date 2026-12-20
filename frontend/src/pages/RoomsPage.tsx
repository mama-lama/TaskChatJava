import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Hash,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  UsersRound,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatFullDate, plural } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { Avatar } from '../components/Avatar';
import { Spinner } from '../components/Spinner';
import { NewRoomModal } from '../components/CreateModals';
import type { RoomSummary } from '../types/api';

const PAGE_SIZE = 12;

function RoomCard({
  room,
  index,
  joining,
  onJoin,
  onOpen,
}: {
  room: RoomSummary;
  index: number;
  joining: boolean;
  onJoin: (room: RoomSummary) => void;
  onOpen: (room: RoomSummary) => void;
}) {
  return (
    <article className={`room-card room-card-tone-${index % 4}`}>
      <div className="room-card-top">
        <Avatar
          name={room.title}
          seed={`room-${room.id}`}
          size="md"
          variant="room"
          icon={<Hash size={20} strokeWidth={2.3} />}
        />
        {room.member && (
          <span className="badge badge-success">
            <Check size={12} />
            Вы состоите
          </span>
        )}
      </div>
      <h3 className="room-card-title">{room.title}</h3>
      <p className="room-card-description">{room.description?.trim() || 'Без описания — но наверняка интересно!'}</p>
      <div className="room-card-meta">
        <span>
          <UsersRound size={14} />
          {room.memberCount} {plural(room.memberCount, ['участник', 'участника', 'участников'])}
        </span>
        <span>с {formatFullDate(room.createdAt)}</span>
      </div>
      <div className="room-card-footer">
        {room.member ? (
          <button type="button" className="btn btn-primary btn-block" onClick={() => onOpen(room)}>
            Открыть комнату
            <ArrowRight size={16} />
          </button>
        ) : (
          <button type="button" className="btn btn-soft btn-block" onClick={() => onJoin(room)} disabled={joining}>
            {joining ? <Spinner size={16} /> : <Plus size={16} />}
            Вступить в комнату
          </button>
        )}
      </div>
    </article>
  );
}

export function RoomsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const q = searchParams.get('q') ?? '';
  const pageParam = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(pageParam) && pageParam > 1 ? pageParam - 1 : 0;

  const [searchInput, setSearchInput] = useState(q);
  const debouncedSearch = useDebounce(searchInput.trim(), 350);
  const [createOpen, setCreateOpen] = useState(false);
  const [joiningId, setJoiningId] = useState<number | null>(null);

  useEffect(() => {
    if (debouncedSearch === q) {
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (debouncedSearch) {
      next.set('q', debouncedSearch);
    } else {
      next.delete('q');
    }
    next.delete('page');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const roomsQuery = useQuery({
    queryKey: ['rooms', { q, page }],
    queryFn: ({ signal }) => api.rooms.list({ search: q, page, size: PAGE_SIZE }, signal),
    placeholderData: keepPreviousData,
    retry: false,
  });

  const setPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 0) {
      next.delete('page');
    } else {
      next.set('page', String(nextPage + 1));
    }
    setSearchParams(next);
  };

  const clearSearch = () => {
    setSearchInput('');
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const handleJoin = async (room: RoomSummary) => {
    if (joiningId !== null) {
      return;
    }
    setJoiningId(room.id);
    try {
      const chat = await api.rooms.join(room.id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['rooms'] }),
        queryClient.invalidateQueries({ queryKey: ['chats'] }),
      ]);
      toast.success(`Добро пожаловать в комнату «${room.title}»!`);
      navigate(`/chats/${chat.id}`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setJoiningId(null);
    }
  };

  const data = roomsQuery.data;
  const rooms = data?.rooms ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const showSkeleton = roomsQuery.isPending;

  return (
    <div className="rooms-page">
      <header className="rooms-header">
        <div className="rooms-header-text">
          <span className="rooms-kicker">
            <Compass size={14} />
            Публичные пространства
          </span>
          <h1>Каталог комнат</h1>
          <p>Найдите комнату по интересам или создайте свою — вступить может любой пользователь.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
          <Plus size={17} />
          Создать комнату
        </button>
      </header>

      <div className="rooms-toolbar">
        <div className="search-field rooms-search">
          <Search size={18} className="search-field-icon" aria-hidden />
          <input
            type="text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Поиск комнат по названию или описанию…"
            aria-label="Поиск комнат"
          />
          {searchInput && (
            <button type="button" className="search-field-clear" onClick={clearSearch} aria-label="Очистить поиск">
              <X size={15} />
            </button>
          )}
        </div>
        {!showSkeleton && !roomsQuery.isError && total > 0 && (
          <span className="rooms-count">
            Найдено: {total} {plural(total, ['комната', 'комнаты', 'комнат'])}
          </span>
        )}
      </div>

      {roomsQuery.isError && (
        <div className="rooms-state">
          <div className="empty-illustration empty-illustration-error">
            <SearchX size={26} />
          </div>
          <h3>Не удалось загрузить комнаты</h3>
          <p>{getErrorMessage(roomsQuery.error)}</p>
          <button type="button" className="btn btn-primary" onClick={() => void roomsQuery.refetch()}>
            <RefreshCw size={15} />
            Попробовать снова
          </button>
        </div>
      )}

      {showSkeleton && (
        <div className="rooms-grid" aria-label="Загрузка комнат">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="room-card room-card-skeleton">
              <span className="skeleton skeleton-avatar" />
              <span className="skeleton skeleton-line skeleton-line-short" />
              <span className="skeleton skeleton-line" />
              <span className="skeleton skeleton-line" />
              <span className="skeleton skeleton-button" />
            </div>
          ))}
        </div>
      )}

      {!showSkeleton && !roomsQuery.isError && rooms.length === 0 && (
        <div className="rooms-state">
          <div className="empty-illustration">
            {q ? <SearchX size={26} /> : <Hash size={26} />}
          </div>
          <h3>{q ? `По запросу «${q}» комнат не нашлось` : 'Комнат пока нет'}</h3>
          <p>
            {q
              ? 'Попробуйте изменить запрос или создайте свою комнату — вдруг она станет первой.'
              : 'Создайте первую комнату и пригласите всех в неё!'}
          </p>
          <div className="rooms-state-actions">
            {q && (
              <button type="button" className="btn btn-ghost" onClick={clearSearch}>
                Сбросить поиск
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={16} />
              Создать комнату
            </button>
          </div>
        </div>
      )}

      {!showSkeleton && !roomsQuery.isError && rooms.length > 0 && (
        <>
          <div className={`rooms-grid ${roomsQuery.isFetching ? 'is-refreshing' : ''}`}>
            {rooms.map((room, index) => (
              <RoomCard
                key={room.id}
                room={room}
                index={index}
                joining={joiningId === room.id}
                onJoin={(target) => void handleJoin(target)}
                onOpen={(target) => navigate(`/chats/${target.id}`)}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <nav className="rooms-pagination" aria-label="Страницы каталога">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={page <= 0 || roomsQuery.isFetching}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft size={16} />
                Назад
              </button>
              <span className="rooms-pagination-info">
                Страница {page + 1} из {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={page + 1 >= totalPages || roomsQuery.isFetching}
                onClick={() => setPage(page + 1)}
              >
                Вперёд
                <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </>
      )}

      <NewRoomModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
