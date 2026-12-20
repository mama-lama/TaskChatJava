import { Loader2 } from 'lucide-react';

export function Spinner({ size = 18, className = '' }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={`spinner ${className}`.trim()} aria-hidden />;
}

export function FullPageLoader({ label = 'Загрузка…' }: { label?: string }) {
  return (
    <div className="full-page-loader">
      <div className="loader-badge">
        <Spinner size={26} />
      </div>
      <span>{label}</span>
    </div>
  );
}
