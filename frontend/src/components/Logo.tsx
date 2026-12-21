import { MessageSquareText } from 'lucide-react';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? 'brand-compact' : ''}`}>
      <span className="brand-mark" aria-hidden="true">
        <MessageSquareText size={compact ? 16 : 18} strokeWidth={2} />
      </span>
      {!compact && (
        <span className="brand-name">
          Task<span>Chat</span>
        </span>
      )}
    </div>
  );
}
