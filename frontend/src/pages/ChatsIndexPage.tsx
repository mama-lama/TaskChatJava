import { Link } from 'react-router-dom';
import { Compass, MessagesSquare } from 'lucide-react';

export function ChatsIndexPage() {
  return (
    <div className="chat-index">
      <div className="chat-index-state">
        <MessagesSquare size={28} strokeWidth={1.75} aria-hidden />
        <h1>Добро пожаловать в TaskChat!</h1>
        <p>Выберите чат в списке слева или создайте новый.</p>
        <Link to="/rooms" className="btn btn-ghost">
          <Compass size={16} />
          Каталог комнат
        </Link>
      </div>
    </div>
  );
}
