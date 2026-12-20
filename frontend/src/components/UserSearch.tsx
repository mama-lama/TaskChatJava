import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Search, UserRoundSearch, X } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { userDisplayName } from '../lib/format';
import { useDebounce } from '../hooks/useDebounce';
import { Avatar } from './Avatar';
import { Spinner } from './Spinner';
import type { User } from '../types/api';

interface UserSearchProps {
  excludeIds?: string[];
  onSelect: (user: User) => void;
  busyId?: string | null;
  disabled?: boolean;
  placeholder?: string;
  emptyText?: string;
  autoFocus?: boolean;
  listLabel?: string;
}

export function UserSearch({
  excludeIds = [],
  onSelect,
  busyId = null,
  disabled = false,
  placeholder = 'Поиск по имени или @username',
  emptyText = 'Пользователи не найдены',
  autoFocus = false,
  listLabel = 'Найденные пользователи',
}: UserSearchProps) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query.trim(), 300);
  const excluded = useMemo(() => new Set(excludeIds), [excludeIds]);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['users', 'search', debouncedQuery],
    queryFn: ({ signal }) => api.users.search(debouncedQuery, 20, signal),
    staleTime: 15_000,
    retry: false,
  });

  const users = (data ?? []).filter((user) => !excluded.has(user.id));
  const showLoader = isLoading || (isFetching && users.length === 0);

  return (
    <div className="user-search">
      <div className="search-field">
        <Search size={17} className="search-field-icon" aria-hidden />
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          data-autofocus={autoFocus ? 'true' : undefined}
          aria-label="Поиск пользователей"
        />
        {query && (
          <button
            type="button"
            className="search-field-clear"
            onClick={() => setQuery('')}
            aria-label="Очистить поиск"
          >
            <X size={15} />
          </button>
        )}
        {isFetching && !showLoader && <Spinner size={15} className="search-field-spinner" />}
      </div>

      <div className="user-search-results" role="list" aria-label={listLabel}>
        {showLoader && (
          <div className="user-search-state">
            <Spinner size={18} />
            <span>Ищем пользователей…</span>
          </div>
        )}

        {!showLoader && error && (
          <div className="user-search-state user-search-error">{getErrorMessage(error)}</div>
        )}

        {!showLoader && !error && users.length === 0 && (
          <div className="user-search-state user-search-empty">
            <UserRoundSearch size={22} />
            <span>{debouncedQuery ? `Никого не нашли по запросу «${debouncedQuery}»` : emptyText}</span>
          </div>
        )}

        {!showLoader &&
          !error &&
          users.map((user) => {
            const busy = busyId === user.id;
            return (
              <button
                key={user.id}
                type="button"
                role="listitem"
                className="user-search-item"
                onClick={() => onSelect(user)}
                disabled={disabled || busyId !== null}
              >
                <Avatar name={userDisplayName(user)} seed={user.id} size="sm" />
                <span className="user-search-info">
                  <span className="user-search-name">{userDisplayName(user)}</span>
                  <span className="user-search-username">@{user.username}</span>
                </span>
                {busy ? <Spinner size={16} /> : <ChevronRight size={17} className="user-search-arrow" />}
              </button>
            );
          })}
      </div>
    </div>
  );
}
