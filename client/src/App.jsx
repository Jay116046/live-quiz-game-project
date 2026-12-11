import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SocketProvider } from './context/SocketContext.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { HostDashboard } from './pages/HostDashboard.jsx';
import { PlayerArena } from './pages/PlayerArena.jsx';
import { AdminDashboard } from './pages/AdminDashboard.jsx';

export default function App() {
  return (
    <SocketProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/host/:roomCode" element={<HostDashboard />} />
          <Route path="/play/:roomCode" element={<PlayerArena />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SocketProvider>
  );
}
