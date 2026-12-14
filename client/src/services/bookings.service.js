import { apiClient } from '../api/axios';

export const bookingsService = {
  async list(params = {}) {
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const { data } = await apiClient.get('/bookings', { params: clean });
    return { bookings: data.data.bookings, meta: data.meta };
  },
  async getById(id) {
    const { data } = await apiClient.get(`/bookings/${id}`);
    return data.data.booking;
  },
  async create(payload) {
    const { data } = await apiClient.post('/bookings', payload);
    return data.data.booking;
  },
  async approve(id) {
    const { data } = await apiClient.patch(`/bookings/${id}/approve`);
    return data.data.booking;
  },
  async reject(id, reason) {
    const { data } = await apiClient.patch(`/bookings/${id}/reject`, { reason });
    return data.data.booking;
  },
  async cancel(id, reason) {
    const { data } = await apiClient.patch(`/bookings/${id}/cancel`, { reason });
    return data.data.booking;
  },
};
