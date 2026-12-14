import { apiClient } from '../api/axios';

export const qrService = {
  async generate(bookingId) {
    const { data } = await apiClient.get(`/qr/bookings/${bookingId}`);
    return data.data;
  },
  async verify(payload) {
    const { data } = await apiClient.post('/qr/verify', payload);
    return data.data.booking;
  },
  async checkOut(bookingId) {
    const { data } = await apiClient.post(`/qr/checkout/${bookingId}`);
    return data.data.booking;
  },
};
