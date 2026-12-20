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
      <div className="not-found-code">404</div>
      <h1>Такой страницы не нашлось</h1>
      <p>Возможно, ссылка устарела или в адресе опечатка.</p>
      <Link to={target} className="btn btn-primary">
        <Compass size={16} />
        {status === 'authenticated' ? 'Вернуться в чаты' : 'На страницу входа'}
      </Link>
    </div>
  );
}
