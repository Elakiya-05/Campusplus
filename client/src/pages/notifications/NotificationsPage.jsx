import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { Pagination } from '../../components/common/Pagination';
import { Skeleton } from '../../components/common/Skeleton';
import { useNotifications } from '../../context/SocketContext';
import { notificationsService } from '../../services/notifications.service';
import { formatDateTime } from '../../utils/formatters';

export function NotificationsPage() {
  const { markRead, markAllRead, connected } = useNotifications();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const data = await notificationsService.list({
        page,
        limit: 15,
        unreadOnly: unreadOnly ? 'true' : 'false',
      });
      setItems(data.notifications || []);
      setMeta(data.meta);
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    await markRead(id);
    setItems((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
  };

  const handleMarkAll = async () => {
    await markAllRead();
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Notifications</h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-slate-400">
            <span>Persistent campus alerts and real-time updates</span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                connected
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {connected ? 'Live Socket Connected' : 'REST Sync'}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label htmlFor="notifications-unread-only" className="flex items-center gap-2 text-xs text-slate-300">
            <input
              id="notifications-unread-only"
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => {
                setUnreadOnly(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border-slate-600 bg-[#1B2433] text-cyan-500"
            />
            Unread only
          </label>
          <Button size="sm" variant="secondary" onClick={handleMarkAll}>
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </Button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="You're all caught up."
        />
      ) : (
        <Card className="divide-y divide-slate-800">
          {items.map((n) => (
            <div
              key={n._id}
              className={`flex items-start justify-between gap-4 p-4 ${
                !n.isRead ? 'bg-cyan-500/5' : ''
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  {!n.isRead && <span className="h-2 w-2 rounded-full bg-cyan-400" />}
                  <p className="text-sm font-semibold text-slate-100">{n.title}</p>
                </div>
                <p className="mt-1 text-xs text-slate-300">{n.message}</p>
                <p className="mt-1 text-[11px] text-slate-500">{formatDateTime(n.createdAt)}</p>
              </div>
              {!n.isRead && (
                <Button size="sm" variant="ghost" onClick={() => handleMarkRead(n._id)}>
                  <Check className="h-3.5 w-3.5" />
                  Mark read
                </Button>
              )}
            </div>
          ))}
          <div className="p-4">
            <Pagination meta={meta} onPageChange={setPage} />
          </div>
        </Card>
      )}
    </div>
  );
}
