import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { WsProvider } from '../context/WsContext';
import { Sidebar } from '../components/Sidebar';
import { ConnectionBanner } from '../components/ConnectionBanner';

const STORAGE_KEY = 'taskchat-sidebar-width';
const MIN_WIDTH = 260;
const MAX_WIDTH = 400;
const DEFAULT_WIDTH = 320;

function clampWidth(value: number): number {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(value)));
}

function readSidebarWidth(): number {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY));
    if (Number.isFinite(stored) && stored > 0) {
      return clampWidth(stored);
    }
  } catch {
    // localStorage may be unavailable
  }
  return DEFAULT_WIDTH;
}

export function ChatsLayout() {
  const { pathname } = useLocation();
  const [sidebarWidth, setSidebarWidth] = useState(readSidebarWidth);
  const [resizing, setResizing] = useState(false);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(sidebarWidth));
    } catch {
      // ignore
    }
  }, [sidebarWidth]);

  const isChatOpen = /^\/chats\/\d+/.test(pathname);
  const isRoomsOpen = pathname.startsWith('/rooms');

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { startX: event.clientX, startWidth: sidebarWidth };
    setResizing(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) {
      return;
    }
    setSidebarWidth(clampWidth(drag.startWidth + event.clientX - drag.startX));
  };

  const stopResize = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) {
      return;
    }
    dragRef.current = null;
    setResizing(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // capture may already be released
    }
  };

  const handleResizerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (event.key === 'ArrowLeft') {
      next = sidebarWidth - 16;
    } else if (event.key === 'ArrowRight') {
      next = sidebarWidth + 16;
    } else if (event.key === 'Home') {
      next = MIN_WIDTH;
    } else if (event.key === 'End') {
      next = MAX_WIDTH;
    }
    if (next !== null) {
      event.preventDefault();
      setSidebarWidth(clampWidth(next));
    }
  };

  const shellStyle = { '--sidebar-width': `${sidebarWidth}px` } as CSSProperties;

  return (
    <WsProvider>
      <div
        className={[
          'app-shell',
          isChatOpen ? 'has-chat-open' : '',
          isRoomsOpen ? 'has-rooms-open' : '',
          resizing ? 'is-resizing' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={shellStyle}
      >
        <Sidebar />
        <div
          className="sidebar-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Изменить ширину списка чатов"
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={MAX_WIDTH}
          aria-valuenow={sidebarWidth}
          tabIndex={0}
          title="Потяните, чтобы изменить ширину списка. Двойной клик — сбросить"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={stopResize}
          onPointerCancel={stopResize}
          onDoubleClick={() => setSidebarWidth(DEFAULT_WIDTH)}
          onKeyDown={handleResizerKeyDown}
        />
        <main className="main-panel">
          <Outlet />
        </main>
        <ConnectionBanner />
      </div>
    </WsProvider>
  );
}
