import type { RawTask, EmployeeEvaluationStats } from './types';

export const isTaskCompleted = (status: string) => {
  const s = (status || '').toLowerCase();
  return ['complete', 'done', 'closed', 'resolved', '100%', '90%'].some(k => s.includes(k));
};

export const isTaskOverdue = (task: RawTask) => {
  if (isTaskCompleted(task.status)) return false;
  if (!task.eta_str || task.eta_str === '—' || task.eta_str === '-') return false;
  const eta = new Date(task.eta_str);
  if (isNaN(eta.getTime())) return false;
  return eta < new Date();
};

export const isTaskYetToStart = (status: string) => {
  const s = (status || '').toLowerCase();
  return s.includes('yet to start');
};



export const getTopPerformers = (stats: Record<string, EmployeeEvaluationStats>) => {
  return Object.values(stats)
    .filter(e => (e.completedTasks || 0) > 0)
    .sort((a, b) => (b.completedTasks || 0) - (a.completedTasks || 0))
    .slice(0, 5);
};

export const getNeedsAttention = (stats: Record<string, EmployeeEvaluationStats>) => {
  return Object.values(stats)
    .filter(e => e.totalTasks > 0)
    .filter(e => e.completionRate < 50 || e.overdueTasks > 3)
    .sort((a, b) => (b.overdueTasks - a.overdueTasks) || (a.completionRate - b.completionRate));
};
