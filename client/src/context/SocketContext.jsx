import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { notificationsService } from '../services/notifications.service';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const SocketContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export function SocketProvider({ children }) {
  const { isAuthenticated, accessToken } = useAuth();
  const { addToast } = useToast();
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await notificationsService.list({ page: 1, limit: 15 });
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Fail silently; Notifications page handles explicit error states
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      setConnected(false);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    fetchNotifications();

    const socket = io(SOCKET_URL, {
      auth: { token: accessToken },
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    socket.on('notification:new', (incoming) => {
      if (!incoming?._id) return;
      setNotifications((prev) => {
        if (prev.some((n) => n._id === incoming._id)) {
          return prev;
        }
        setUnreadCount((count) => count + 1);
        addToast({
          title: incoming.title,
          message: incoming.message,
          type: 'info',
        });
        return [incoming, ...prev].slice(0, 20);
      });
    });

    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [isAuthenticated, accessToken, fetchNotifications, addToast]);

  const markRead = useCallback(async (id) => {
    const updated = await notificationsService.markRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n._id === id ? { ...n, isRead: true, readAt: updated.readAt } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    return updated;
  }, []);

  const markAllRead = useCallback(async () => {
    await notificationsService.markAllRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  }, []);

  return (
    <SocketContext.Provider
      value={{
        connected,
        notifications,
        unreadCount,
        fetchNotifications,
        markRead,
        markAllRead,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useNotifications must be used within SocketProvider');
  return ctx;
}
