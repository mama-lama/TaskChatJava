import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';

export function NotFoundPage() {
  const { status } = useAuth();
  const target = status === 'authenticated' ? '/chats' : '/login';
  return (
    <div className="not-found-page">
      <Logo />
      <div className="not-found-code">Ошибка 404</div>
      <h1>Страница не найдена</h1>
      <p>Ссылка устарела или в адресе опечатка.</p>
      <Link to={target} className="btn btn-primary">
        <Compass size={16} />
        {status === 'authenticated' ? 'К чатам' : 'На страницу входа'}
      </Link>
    </div>
  );
}
