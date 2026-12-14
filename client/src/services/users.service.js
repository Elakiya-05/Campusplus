import { apiClient } from '../api/axios';

export const usersService = {
  async list(params = {}) {
    const { data } = await apiClient.get('/users', { params });
    return { users: data.data.users, meta: data.meta };
  },
  async updateRole(userId, payload) {
    const { data } = await apiClient.patch(`/users/${userId}/role`, payload);
    return data.data.user;
  },
};
