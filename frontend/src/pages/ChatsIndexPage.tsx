import { Link } from 'react-router-dom';
import { Compass, DoorOpen, MessagesSquare, Plus, Sparkles, UsersRound, UserRoundPlus } from 'lucide-react';

export function ChatsIndexPage() {
  return (
    <div className="chat-index">
      <div className="chat-index-art" aria-hidden="true">
        <div className="chat-index-bubble bubble-1">
          <Sparkles size={16} />
          Привет! Давно не виделись
        </div>
        <div className="chat-index-bubble bubble-2">Как тебе новый TaskChat?</div>
        <div className="chat-index-bubble bubble-3">
          <span className="typing-dots">
            <span />
            <span />
            <span />
          </span>
        </div>
        <div className="chat-index-icon">
          <MessagesSquare size={38} strokeWidth={1.9} />
        </div>
      </div>

      <h1>Добро пожаловать в TaskChat!</h1>
      <p className="chat-index-lead">
        Выберите чат в списке слева или начните что-то новое. Всё общение — комнаты, группы и личные
        переписки — уже ждёт вас.
      </p>

      <div className="chat-index-cards">
        <div className="index-card">
          <span className="index-card-icon">
            <UserRoundPlus size={20} />
          </span>
          <h3>Личный чат</h3>
          <p>Найдите собеседника по имени и начните переписку один на один.</p>
        </div>
        <div className="index-card">
          <span className="index-card-icon index-card-icon-group">
            <UsersRound size={20} />
          </span>
          <h3>Группа</h3>
          <p>Соберите друзей или команду, приглашайте участников и общайтесь вместе.</p>
        </div>
        <div className="index-card">
          <span className="index-card-icon index-card-icon-room">
            <DoorOpen size={20} />
          </span>
          <h3>Комната</h3>
          <p>Публичное пространство на любой вкус — вступить может каждый.</p>
        </div>
      </div>

      <div className="chat-index-actions">
        <Link to="/rooms" className="btn btn-primary">
          <Compass size={17} />
          Открыть каталог комнат
        </Link>
        <span className="chat-index-tip">
          <Plus size={15} />
          Новый чат создаётся кнопкой «+» в левом верхнем углу
        </span>
      </div>
    </div>
  );
}
