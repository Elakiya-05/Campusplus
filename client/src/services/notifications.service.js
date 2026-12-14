import { apiClient } from '../api/axios';

export const notificationsService = {
  async list(params = {}) {
    const { data } = await apiClient.get('/notifications', { params });
    return {
      notifications: data.data.notifications,
      unreadCount: data.data.unreadCount,
      meta: data.meta,
    };
  },
  async markRead(id) {
    const { data } = await apiClient.patch(`/notifications/${id}/read`);
    return data.data.notification;
  },
  async markAllRead() {
    const { data } = await apiClient.patch('/notifications/read-all');
    return data.data;
  },
};
