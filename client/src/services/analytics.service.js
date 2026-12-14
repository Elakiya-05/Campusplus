import { apiClient } from '../api/axios';

export const analyticsService = {
  async getOverview(params = {}) {
    const { data } = await apiClient.get('/analytics/overview', { params });
    return data.data;
  },
};
