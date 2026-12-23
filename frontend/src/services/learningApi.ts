import { api, resolveFileUrl } from './api';

export { resolveFileUrl };

export const learningApi = {
  getLogs: () => api.get('/learning/logs'),
  getLearningInterns: () => api.get('/employees/learning-interns'),
  createLog: (data: any) => api.post('/learning/logs', data),
  updateLog: (logId: number, data: any) => api.put(`/learning/logs/${logId}`, data),
  deleteLog: (logId: number) => api.delete(`/learning/logs/${logId}`),
  getMaterials: () => api.get('/learning/materials'),
  createMaterial: (data: FormData) => api.post('/learning/materials', data, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  updateMaterial: (materialId: number, data: FormData) => api.put(`/learning/materials/${materialId}`, data, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  deleteMaterial: (materialId: number) => api.delete(`/learning/materials/${materialId}`),
  getTrackerCsv: () => api.get('/learning/tracker-csv'),
  updateTrackerCsv: (data: any[]) => api.post('/learning/tracker-csv', data),
  promoteIntern: (employeeId: number) => api.put(`/employees/${employeeId}/promote-track`),
};
