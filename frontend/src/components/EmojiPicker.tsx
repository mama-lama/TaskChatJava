import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Emoji, EmojiMartData } from '@emoji-mart/data';
import { Search, SearchX, X } from 'lucide-react';
import {
  EMOJI_CATEGORIES,
  MAX_RECENT_EMOJI,
  RECENT_EMOJI_CATEGORY,
  filterEmojis,
  getNativeEmoji,
  readRecentEmojis,
  writeRecentEmojis,
} from '../lib/emoji';
import { Spinner } from './Spinner';

interface EmojiPickerProps {
  onSelect: (native: string) => void;
}

export function EmojiPicker({ onSelect }: EmojiPickerProps) {
  const [data, setData] = useState<EmojiMartData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>(readRecentEmojis);
  const [activeCategory, setActiveCategory] = useState(() =>
    recentIds.length > 0 ? RECENT_EMOJI_CATEGORY.id : 'people',
  );
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    import('@emoji-mart/data')
      .then((module) => {
        if (cancelled) {
          return;
        }
        const wrapped = module as unknown as { default?: EmojiMartData } & Partial<EmojiMartData>;
        const loaded = wrapped.default ?? (wrapped as EmojiMartData);
        if (!loaded?.emojis || !Array.isArray(loaded.categories)) {
          setLoadError(true);
          return;
        }
        setData(loaded);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const coarsePointer =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (!coarsePointer) {
      searchRef.current?.focus();
    }
  }, []);

  const normalizedQuery = query.trim();

  const recentEmojis = useMemo(() => {
    if (!data) {
      return [] as Emoji[];
    }
    return recentIds
      .map((id) => data.emojis[id])
      .filter((item): item is Emoji => Boolean(item?.skins?.length));
  }, [data, recentIds]);

  useEffect(() => {
    if (data && activeCategory === RECENT_EMOJI_CATEGORY.id && recentEmojis.length === 0) {
      setActiveCategory('people');
    }
  }, [activeCategory, data, recentEmojis.length]);

  const searchResults = useMemo(() => (data ? filterEmojis(data, query) : []), [data, query]);

  const visibleEmojis = useMemo(() => {
    if (!data) {
      return [] as Emoji[];
    }
    if (normalizedQuery) {
      return searchResults;
    }
    if (activeCategory === 'recent') {
      return recentEmojis;
    }
    const category = data.categories.find((item) => item.id === activeCategory);
    if (!category) {
      return [] as Emoji[];
    }
    return category.emojis
      .map((id) => data.emojis[id])
      .filter((item): item is Emoji => Boolean(item?.skins?.length));
  }, [activeCategory, data, normalizedQuery, recentEmojis, searchResults]);

  const selectEmoji = (emoji: Emoji) => {
    const native = getNativeEmoji(emoji);
    if (!native) {
      return;
    }
    onSelect(native);
    setRecentIds((previous) => {
      const next = [emoji.id, ...previous.filter((id) => id !== emoji.id)].slice(0, MAX_RECENT_EMOJI);
      writeRecentEmojis(next);
      return next;
    });
  };

  const selectCategory = (id: string) => {
    setQuery('');
    setActiveCategory(id);
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (normalizedQuery && visibleEmojis[0]) {
        selectEmoji(visibleEmojis[0]);
      }
    }
  };

  return (
    <div className="emoji-picker" role="dialog" aria-label="Выбор эмодзи">
      <div className="search-field emoji-search">
        <Search size={18} className="search-field-icon" aria-hidden />
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Поиск эмодзи"
          aria-label="Поиск эмодзи"
          autoComplete="off"
          spellCheck={false}
        />
        {query && (
          <button
            type="button"
            className="search-field-clear"
            onClick={() => {
              setQuery('');
              searchRef.current?.focus();
            }}
            aria-label="Очистить поиск"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="emoji-tabs" role="tablist" aria-label="Категории эмодзи">
        {recentEmojis.length > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={!normalizedQuery && activeCategory === RECENT_EMOJI_CATEGORY.id}
            aria-label={RECENT_EMOJI_CATEGORY.label}
            title={RECENT_EMOJI_CATEGORY.label}
            className={`emoji-tab ${!normalizedQuery && activeCategory === RECENT_EMOJI_CATEGORY.id ? 'is-active' : ''}`}
            onClick={() => selectCategory(RECENT_EMOJI_CATEGORY.id)}
          >
            <RECENT_EMOJI_CATEGORY.icon size={18} />
          </button>
        )}
        {EMOJI_CATEGORIES.map((category) => {
          const Icon = category.icon;
          const active = !normalizedQuery && activeCategory === category.id;
          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={category.label}
              title={category.label}
              className={`emoji-tab ${active ? 'is-active' : ''}`}
              onClick={() => selectCategory(category.id)}
            >
              <Icon size={18} />
            </button>
          );
        })}
      </div>

      <div className="emoji-grid">
        {!data && !loadError && (
          <div className="emoji-state">
            <Spinner size={18} />
            <span>Загружаем эмодзи…</span>
          </div>
        )}

        {loadError && (
          <div className="emoji-state">
            <SearchX size={20} />
            <span>Не удалось загрузить эмодзи</span>
          </div>
        )}

        {data && visibleEmojis.length === 0 && (
          <div className="emoji-state">
            <SearchX size={20} />
            <span>Ничего не найдено</span>
          </div>
        )}

        {data &&
          visibleEmojis.map((emoji) => (
            <button
              key={emoji.id}
              type="button"
              className="emoji-cell"
              data-emoji-id={emoji.id}
              aria-label={emoji.name}
              title={emoji.name}
              onClick={() => selectEmoji(emoji)}
            >
              {getNativeEmoji(emoji)}
            </button>
          ))}
      </div>
    </div>
  );
}
