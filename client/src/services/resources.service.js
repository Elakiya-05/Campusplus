import { apiClient } from '../api/axios';

export const resourcesService = {
  async list(params = {}) {
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const { data } = await apiClient.get('/resources', { params: clean });
    return { resources: data.data.resources, meta: data.meta };
  },
  async getById(id) {
    const { data } = await apiClient.get(`/resources/${id}`);
    return data.data.resource;
  },
  async getAvailability(id, params = {}) {
    const { data } = await apiClient.get(`/resources/${id}/availability`, { params });
    return data.data;
  },
  async create(payload) {
    const { data } = await apiClient.post('/resources', payload);
    return data.data.resource;
  },
  async update(id, payload) {
    const { data } = await apiClient.patch(`/resources/${id}`, payload);
    return data.data.resource;
  },
  async deactivate(id) {
    const { data } = await apiClient.delete(`/resources/${id}`);
    return data.data.resource;
  },
};
