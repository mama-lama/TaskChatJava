import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { ApiError } from './lib/api';
import { sanitizeNextPath } from './lib/validation';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FullPageLoader } from './components/Spinner';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ChatsLayout } from './pages/ChatsLayout';
import { ChatsIndexPage } from './pages/ChatsIndexPage';
import { ChatPage } from './pages/ChatPage';
import { RoomsPage } from './pages/RoomsPage';
import { NotFoundPage } from './pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 5000,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && [400, 401, 403, 404].includes(error.status)) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

function RootRedirect() {
  const { status } = useAuth();
  if (status === 'loading') {
    return <FullPageLoader label="Загружаем TaskChat…" />;
  }
  return <Navigate to={status === 'authenticated' ? '/chats' : '/login'} replace />;
}

function PublicOnlyRoute() {
  const { status } = useAuth();
  const [searchParams] = useSearchParams();
  if (status === 'loading') {
    return <FullPageLoader label="Загружаем TaskChat…" />;
  }
  if (status === 'authenticated') {
    return <Navigate to={sanitizeNextPath(searchParams.get('next'))} replace />;
  }
  return <Outlet />;
}

function ProtectedRoute() {
  const { status, sessionExpired } = useAuth();
  const location = useLocation();
  if (status === 'loading') {
    return <FullPageLoader label="Проверяем сессию…" />;
  }
  if (status === 'guest') {
    const current = `${location.pathname}${location.search}`;
    const needsNext = current && current !== '/' && current !== '/chats';
    const params = new URLSearchParams();
    if (needsNext) {
      params.set('next', current);
    }
    if (sessionExpired) {
      params.set('expired', '1');
    }
    const query = params.toString();
    return <Navigate to={query ? `/login?${query}` : '/login'} replace />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <Routes>
                <Route path="/" element={<RootRedirect />} />
                <Route element={<PublicOnlyRoute />}>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                </Route>
                <Route element={<ProtectedRoute />}>
                  <Route element={<ChatsLayout />}>
                    <Route path="/chats" element={<ChatsIndexPage />} />
                    <Route path="/chats/:chatId" element={<ChatPage />} />
                    <Route path="/rooms" element={<RoomsPage />} />
                  </Route>
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
