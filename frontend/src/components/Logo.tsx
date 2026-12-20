import { Heart, MessageSquareText } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export function Logo({ compact = false }: { compact?: boolean }) {
  const { theme } = useTheme();
  return (
    <div className={`brand ${compact ? 'brand-compact' : ''}`}>
      <span className="brand-mark" aria-hidden="true">
        <MessageSquareText size={compact ? 18 : 21} strokeWidth={2.4} />
        {theme === 'pink' && (
          <span className="brand-heart">
            <Heart size={11} fill="currentColor" strokeWidth={0} />
          </span>
        )}
      </span>
      {!compact && (
        <span className="brand-name">
          Task<span>Chat</span>
        </span>
      )}
    </div>
  );
}
