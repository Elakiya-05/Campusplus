import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNotifications } from '../../context/SocketContext';
import { formatDateTime } from '../../utils/formatters';

export function NotificationDropdown() {
  const { notifications, unreadCount, markRead, markAllRead, connected } = useNotifications();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Toggle notifications"
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-[#1B2433] text-slate-300 hover:border-slate-700 hover:text-white focus-ring"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-cyan-500 px-1 text-[10px] font-bold text-slate-950">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-800 bg-[#111827] shadow-2xl z-40">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-100">Notifications</span>
              <span
                title={connected ? 'Real-time connected' : 'Polling/REST fallback'}
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead()}
                className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-800/80 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-400">
                No notifications yet.
              </p>
            ) : (
              notifications.slice(0, 6).map((item) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => {
                    if (!item.isRead) markRead(item._id);
                  }}
                  className={`w-full px-4 py-3 text-left transition-colors hover:bg-[#1B2433]/60 ${
                    !item.isRead ? 'bg-cyan-500/5' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-200">{item.title}</p>
                    {!item.isRead && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-400" />
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{item.message}</p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {formatDateTime(item.createdAt)}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-slate-800 px-4 py-2.5 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
