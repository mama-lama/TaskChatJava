import { useEffect, useRef } from 'react';
import { WifiOff } from 'lucide-react';
import { useWs } from '../context/WsContext';
import { useToast } from '../context/ToastContext';

export function ConnectionBanner() {
  const { status } = useWs();
  const toast = useToast();
  const previousStatus = useRef(status);
  const everConnected = useRef(false);

  useEffect(() => {
    if (status === 'connected') {
      if (everConnected.current && previousStatus.current !== 'connected') {
        toast.toast('Соединение восстановлено', 'success');
      }
      everConnected.current = true;
    }
    previousStatus.current = status;
  }, [status, toast]);

  if (status === 'connected') {
    return null;
  }

  return (
    <div className={`connection-banner ${status === 'connecting' ? 'is-connecting' : ''}`} role="status">
      {status === 'connecting' ? (
        <span className="connection-pulse" aria-hidden />
      ) : (
        <WifiOff size={15} aria-hidden />
      )}
      <span>
        {status === 'connecting'
          ? 'Подключаемся к серверу сообщений…'
          : 'Соединение потеряно. Переподключаемся…'}
      </span>
    </div>
  );
}
