import { Outlet } from 'react-router-dom';
import { WsProvider } from '../context/WsContext';
import { Sidebar } from '../components/Sidebar';
import { ConnectionBanner } from '../components/ConnectionBanner';

export function ChatsLayout() {
  return (
    <WsProvider>
      <div className="app-shell">
        <Sidebar />
        <main className="main-panel">
          <Outlet />
        </main>
        <ConnectionBanner />
      </div>
    </WsProvider>
  );
}
