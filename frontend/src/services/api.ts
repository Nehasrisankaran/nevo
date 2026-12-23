import axios from 'axios';

const getBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  // If running in browser on a deployed VM, default to that host on port 8050 (or VITE_BACKEND_PORT)
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    const port = import.meta.env.VITE_BACKEND_PORT || '8050';
    return `${window.location.protocol}//${window.location.hostname}:${port}/api/v1`;
  }
  // Local development default
  const localPort = import.meta.env.VITE_BACKEND_PORT || '8000';
  return `http://localhost:${localPort}/api/v1`;
};

export const BASE_URL = getBaseUrl();
export const BACKEND_ORIGIN = BASE_URL.replace(/\/api\/v1\/?$/, '');

/**
 * Resolves a material or uploaded file URL to an absolute accessible URL:
 * - If url starts with legacy "http://localhost:8000/", rewrites it to use BACKEND_ORIGIN
 * - If url is already an absolute external URL ("http://" or "https://"), returns it unchanged
 * - If url is a relative path (e.g. "/uploads/..."), prepends BACKEND_ORIGIN
 */
export const resolveFileUrl = (url?: string | null): string => {
  if (!url) return '';
  if (url.startsWith('http://localhost:8000/')) {
    const relativePath = url.substring('http://localhost:8000'.length);
    return `${BACKEND_ORIGIN}${relativePath}`;
  }
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  if (url.startsWith('/')) {
    return `${BACKEND_ORIGIN}${url}`;
  }
  return `${BACKEND_ORIGIN}/${url}`;
};

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Attach token on each request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Refresh token on 401
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    
    // Skip interceptor logic for auth endpoints
    if (original.url?.includes('/auth/login') || original.url?.includes('/auth/refresh') || original.url?.includes('/auth/register')) {
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refresh = localStorage.getItem('refresh_token');
      if (refresh) {
        try {
          const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refresh_token: refresh });
          localStorage.setItem('access_token', data.access_token);
          localStorage.setItem('refresh_token', data.refresh_token);
          original.headers.Authorization = `Bearer ${data.access_token}`;
          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = '/login';
        }
      } else {
        localStorage.clear();
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// ── Auth ─────────────────────────────────────────────────
export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  register: (data: { email: string; password: string; full_name: string; organization_id?: number }) =>
    api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
  updateMe: (data: any) => api.patch('/auth/me', data),
  changePassword: (data: any) => api.post('/auth/change-password', data),
};

// ── Organization ─────────────────────────────────────────
export const orgApi = {
  create: (data: any) => api.post('/organizations', data),
  get: (id: number) => api.get(`/organizations/${id}`),
  update: (id: number, data: any) => api.patch(`/organizations/${id}`, data),
  departments: (orgId: number) => api.get(`/organizations/${orgId}/departments`),
  createDepartment: (data: any) => api.post('/departments', data),
  employees: (orgId: number, params?: { branch?: string }) => api.get(`/organizations/${orgId}/employees`, { params }),
  createEmployee: (data: any) => api.post('/employees', data),
  teams: (orgId: number) => api.get(`/organizations/${orgId}/teams`),
  createTeam: (data: any) => api.post('/teams', data),
  updateTeam: (teamId: number, data: any) => api.patch(`/teams/${teamId}`, data),
  deleteTeam: (teamId: number) => api.delete(`/teams/${teamId}`),
  addTeamMember: (teamId: number, employeeId: number) => api.post(`/teams/${teamId}/members`, { employee_id: employeeId }),
  removeTeamMember: (teamId: number, employeeId: number) => api.delete(`/teams/${teamId}/members/${employeeId}`),
  dashboard: (orgId: number) => api.get(`/organizations/${orgId}/dashboard`),
};

// ── Projects ─────────────────────────────────────────────
export const projectApi = {
  list: (orgId: number) => api.get(`/organizations/${orgId}/projects`),
  create: (data: any) => api.post('/projects', data),
  get: (id: number) => api.get(`/projects/${id}`),
  update: (id: number, data: any) => api.patch(`/projects/${id}`, data),
  delete: (id: number) => api.delete(`/projects/${id}`),
  // Scheduling & Projections
  getScheduleHealth: (projectId: number) => api.get(`/projects/${projectId}/schedule-health`),
  getCalendar: (projectId: number, params?: Record<string, any>) => api.get(`/projects/${projectId}/calendar`, { params }),
  getOrgCalendar: (orgId: number, params?: Record<string, any>) => api.get(`/organizations/${orgId}/calendar`, { params }),
  getTimeline: (projectId: number) => api.get(`/projects/${projectId}/timeline`),
  getGantt: (projectId: number) => api.get(`/projects/${projectId}/gantt`),
  // Milestones
  getMilestones: (projectId: number) => api.get(`/projects/${projectId}/milestones`),
  createMilestone: (projectId: number, data: any) => api.post(`/projects/${projectId}/milestones`, data),
  updateMilestone: (milestoneId: number, data: any) => api.patch(`/milestones/${milestoneId}`, data),
  deleteMilestone: (milestoneId: number) => api.delete(`/milestones/${milestoneId}`),
};

// ── People ────────────────────────────────────────────────
export const peopleApi = {
  get: (empId: number) => api.get(`/employees/${empId}`),
  update: (empId: number, data: any) => api.patch(`/employees/${empId}`, data),
  tasks: (empId: number, params?: Record<string, any>) =>
    api.get(`/employees/${empId}/tasks`, { params }),
  assignTask: (empId: number, data: any) =>
    api.post(`/employees/${empId}/tasks`, data),
  projects: (empId: number) => api.get(`/employees/${empId}/projects`),
  teams: (empId: number) => api.get(`/employees/${empId}/teams`),
  directReports: (empId: number) => api.get(`/employees/${empId}/direct-reports`),
  activity: (empId: number, limit = 30) =>
    api.get(`/employees/${empId}/activity`, { params: { limit } }),
  suspend: (empId: number) => api.post(`/employees/${empId}/suspend`, {}),
  activate: (empId: number) => api.post(`/employees/${empId}/activate`, {}),
  deactivate: (empId: number) => api.post(`/employees/${empId}/deactivate`, {}),
  transferWork: (empId: number, toEmployeeId: number) =>
    api.post(`/employees/${empId}/transfer-work`, { to_employee_id: toEmployeeId }),
};

// ── Tasks ─────────────────────────────────────────────────
export const taskApi = {
  allOrgTasks: (orgId: number) => api.get(`/organizations/${orgId}/all-tasks`),
  myTasks: (orgId: number) => api.get(`/organizations/${orgId}/my-tasks`),
  list: (projectId: number, params?: { status?: string; assignee_id?: number }) =>
    api.get(`/projects/${projectId}/tasks`, { params }),
  create: (projectId: number, data: any) => api.post(`/projects/${projectId}/tasks`, data),
  get: (id: number) => api.get(`/tasks/${id}`),
  update: (id: number, data: any) => api.patch(`/tasks/${id}`, data),
  delete: (id: number) => api.delete(`/tasks/${id}`),
  // Schedule quick update
  updateSchedule: (taskId: number, data: { start_date?: string; due_date?: string; estimated_hours?: number }) =>
    api.patch(`/tasks/${taskId}/schedule`, data),
  // Dependencies
  dependencies: (taskId: number) => api.get(`/tasks/${taskId}/dependencies`),
  addDependency: (taskId: number, data: { source_task_id: number; target_task_id: number; dependency_type?: string }) =>
    api.post(`/tasks/${taskId}/dependencies`, data),
  deleteDependency: (dependencyId: number) => api.delete(`/dependencies/${dependencyId}`),
  // Comments
  comments: (taskId: number) => api.get(`/tasks/${taskId}/comments`),
  addComment: (taskId: number, content: string) =>
    api.post(`/tasks/${taskId}/comments`, { content }),
  updateComment: (taskId: number, commentId: number, content: string) =>
    api.put(`/tasks/${taskId}/comments/${commentId}`, { content }),
  deleteComment: (taskId: number, commentId: number) =>
    api.delete(`/tasks/${taskId}/comments/${commentId}`),
  // Subtasks
  subtasks: (taskId: number) => api.get(`/tasks/${taskId}/subtasks`),
  createSubtask: (taskId: number, data: any) => api.post(`/tasks/${taskId}/subtasks`, data),
  // Activity
  activity: (taskId: number) => api.get(`/tasks/${taskId}/activity`),
};

// ── Holidays & Events ──────────────────────────────────────
export const holidayApi = {
  list: (_orgId: number, params?: { year?: number }) => api.get(`/holidays`, { params }),
  create: (_orgId: number, data: { name: string; date: string; event_type?: string; description?: string }) => api.post(`/holidays`, data),
  delete: (holidayId: number) => api.delete(`/holidays/${holidayId}`),
};

// ── Access & Roles ───────────────────────────────────────
export const accessApi = {
  getPolicies: (orgId: number) => api.get(`/organizations/${orgId}/access-policies`),
  updatePolicies: (orgId: number, data: { policies: any[] }) => api.put(`/organizations/${orgId}/access-policies`, data),
};

// ── Leave / WFH ──────────────────────────────────────────
export const leaveApi = {
  types: () => api.get('/leave/types'),
  balances: () => api.get('/leave/balances'),
  uploadAttachment: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/leave/requests/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  apply: (data: { leave_type_id: number; start_date: string; end_date: string; reason?: string; attachment_url?: string }) =>
    api.post('/leave/requests', data),
  myRequests: () => api.get('/leave/requests/my'),
  pending: () => api.get('/leave/requests/pending'),
  all: () => api.get('/leave/requests/all'),
  approve: (id: number) => api.patch(`/leave/requests/${id}/approve`),
  reject: (id: number) => api.patch(`/leave/requests/${id}/reject`),
  withdraw: (id: number) => api.patch(`/leave/requests/${id}/withdraw`),
};

// ── Performance & Goals ──────────────────────────────────
export const performanceApi = {
  me: (params: { start_date: string; end_date: string; report_id?: number }) =>
    api.get('/performance/me', { params }),
  employee: (employeeId: number, params: { start_date: string; end_date: string; report_id?: number }) =>
    api.get(`/performance/employees/${employeeId}`, { params }),
  organization: () => api.get('/performance/organization'),
};

// ── Meetings & Schedule ──────────────────────────────────
export const meetingApi = {
  list: (params?: { start_date?: string; end_date?: string; limit?: number; scope?: string }) =>
    api.get('/meetings', { params }),
  create: (data: {
    title: string;
    description?: string;
    platform?: string;
    meeting_link?: string;
    location?: string;
    start_time: string;
    end_time?: string;
    attendees?: any[];
  }) => api.post('/meetings', data),
  update: (id: number, data: any) => api.put(`/meetings/${id}`, data),
  delete: (id: number) => api.delete(`/meetings/${id}`),
  getIcsUrl: (id: number) => `${BASE_URL}/meetings/${id}/ics`,
  getTeamsCoordinates: () => api.get('/meetings/teams/coordinates'),
  quickTeamsMeeting: () => api.post('/meetings/quick-teams'),
};

// ── Attendance & Office Wi-Fi ─────────────────────────────
export const attendanceApi = {
  getWifiConfig: () => api.get('/attendance/wifi-config'),
  updateWifiConfig: (data: { wifi_ip: string; wifi_ip_prefix?: string; wifi_ssid?: string }) =>
    api.post('/attendance/wifi-config', data),
};
