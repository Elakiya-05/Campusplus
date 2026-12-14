import { apiClient } from '../api/axios';

export const maintenanceService = {
  async list(params = {}) {
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const { data } = await apiClient.get('/maintenance', { params: clean });
    return { maintenanceRequests: data.data.maintenanceRequests, meta: data.meta };
  },
  async create(formData, onUploadProgress) {
    const { data } = await apiClient.post('/maintenance', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
    return data.data;
  },
  async update(id, payload) {
    const { data } = await apiClient.patch(`/maintenance/${id}`, payload);
    return data.data.maintenanceRequest;
  },
};
