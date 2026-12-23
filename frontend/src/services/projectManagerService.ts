import axios from 'axios';
import { api } from './api';

const TEAMS_BASE_URL = `${api.defaults.baseURL}/teams`;

export const teamsApi = axios.create({
  baseURL: TEAMS_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

teamsApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

teamsApi.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('access_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export const projectManagerService = {
  getSummary: (timeframe?: string, custom_start?: string, custom_end?: string) => 
    api.get('/pm/summary', { params: { timeframe, custom_start, custom_end } }),
  getExecutiveSummary: () => api.get('/pm/summary'),
  getTasks: (params?: { project?: string; assignee?: string; status?: string; timeframe?: string; custom_start?: string; custom_end?: string }) => 
    api.get('/pm/tasks', { params }),
  getPendingTasks: () => api.get('/pm/tasks/pending'),
  sendReminders: (params?: { target_email?: string; is_evening?: boolean; is_monday?: boolean }) => 
    teamsApi.post('/send-reminders', null, { params }),
  sendRemindersSync: (params?: { target_email?: string; is_evening?: boolean; is_monday?: boolean }) => 
    teamsApi.post('/send-reminders/sync', null, { params }),
  getUtilization: (timeframe?: string, custom_start?: string, custom_end?: string) => 
    api.get('/pm/utilization', { params: { timeframe, custom_start, custom_end } }),
  getResourceUtilization: (timeframe?: string) => api.get('/pm/utilization', { params: { timeframe } }),
  getDeliveryRisks: () => api.get('/pm/tasks/pending'),
  getMilestones: (project?: string) => api.get('/pm/milestones', { params: { project } }),
  createMilestone: (data: any) => teamsApi.post('/targets', data),
  getEmployees: () => api.get('/pm/employees').then(res => {
    return res;
  }).catch(err => {
    console.error('projectManagerService.getEmployees ERROR:', err.response?.data || err.message);
    throw err;
  }),
  getSkills: (employeeName: string) => teamsApi.get(`/skills/${encodeURIComponent(employeeName)}`),
  generateSkills: (employeeName: string) => teamsApi.get(`/skills/generate/${encodeURIComponent(employeeName)}`),
  updateSkills: (data: { employee_name: string; strengths?: string; weaknesses?: string }) => teamsApi.post('/skills', data),
  getTeamsReplies: (limit = 100) => teamsApi.get('/replied-history', { params: { limit } }),
  getPendingReplies: () => teamsApi.get('/pending-replies'),
  pollReplies: () => teamsApi.post('/teams/poll-replies/background'),
  getReminderHistory: (limit = 100) => teamsApi.get('/reminder-history', { params: { limit } }),
  getLogs: (limit = 100) => teamsApi.get('/logs', { params: { limit } }),
  getActivityLog: (limit = 100) => teamsApi.get('/logs', { params: { limit } }),
  getExcelSheets: () => teamsApi.get('/excel/sheets'),
  getExcelData: (sheet?: string) => teamsApi.get('/excel/data', { params: { sheet } }),
  getConfig: () => teamsApi.get('/config'),
  updateConfig: (data: any) => teamsApi.post('/config', data),
  getDeliveryAnalytics: (timeframe?: string) => api.get('/pm/delivery-analytics', { params: { timeframe } }),
  getSchedulerStatus: () => teamsApi.get('/scheduler/status'),
  triggerDailyReport: () => api.post('/pm/reports/trigger-daily'),
  triggerWeeklyReport: () => api.post('/pm/reports/trigger-weekly'),
  triggerMonthlyReport: () => api.post('/pm/reports/trigger-monthly'),
  sendTestTeamsMessage: (data?: { recipient_email?: string; message?: string; force_recipient?: boolean }) =>
    teamsApi.post('/test-message', data),
  getEmployeeEvaluations: () => api.get('/pm/employee-evaluations'),

  // Individual trigger methods for Teams & Email testing studio
  triggerMorningReminder: (sync = true) =>
    teamsApi.post('/send-reminders' + (sync ? '/sync' : ''), null, { params: { is_evening: false, is_monday: false } }),
  triggerMondayKickoff: () =>
    teamsApi.post('/send-reminders/sync', null, { params: { is_evening: false, is_monday: true } }),
  triggerEveningCheckin: () =>
    teamsApi.post('/send-reminders/sync', null, { params: { is_evening: true } }),
  triggerNewTaskCheck: (params?: { recipient_email?: string; force_recipient?: boolean; force_test?: boolean }) =>
    teamsApi.post('/teams/check-new-tasks/sync', null, { params }),
  triggerPollRepliesSync: () =>
    teamsApi.post('/teams/poll-replies'),
  triggerEODDirectorsReport: () =>
    teamsApi.post('/reports/eod-directors'),
  triggerUtilizationReport: () =>
    teamsApi.post('/reports/utilization'),
  triggerWeeklyStatusReport: () =>
    teamsApi.post('/reports/weekly-status'),
  triggerUnassignedReport: () =>
    teamsApi.post('/reports/unassigned'),
  triggerMilestoneTest: (data?: { employee_name?: string; mock_years?: number; mock_email?: string }) =>
    teamsApi.post('/sharepoint/test-milestone', null, { params: data }),
  triggerTokenCheck: () =>
    teamsApi.post('/teams/test-token-check'),
  triggerEmailFallbackTest: (recipient_email?: string) =>
    teamsApi.post('/teams/test-email-fallback', null, { params: { recipient_email } }),
  triggerAIMitigationTest: (data: { task_name: string; task_desc: string; delay_reason: string }) =>
    teamsApi.post('/teams/test-ai-mitigation', null, { params: data }),

  // Teams Re-Authentication via Device Code Flow (browser-based)
  initiateDeviceLogin: () =>
    teamsApi.post('/teams/initiate-device-login'),
  pollDeviceLogin: () =>
    teamsApi.post('/teams/poll-device-login'),
  triggerTokenRevoke: () =>
    teamsApi.post('/teams/test-token-revoke'),
  triggerTokenRestore: () =>
    teamsApi.post('/teams/test-token-restore'),
};
