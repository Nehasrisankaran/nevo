import { taskApi } from './api';
import { bugsService } from './bugsService';
import type { Task, TaskStatus, Bug, BugStatus } from '../types';

export type TaskSourceType = 'fanam' | 'sharepoint_task' | 'bug';
export type WorkItemType = 'task' | 'bug';

export interface UnifiedTask {
  id: string | number;
  title: string;
  description?: string;
  project: string;
  assignee: string;
  status: TaskStatus;
  priority: 'low' | 'medium' | 'high' | 'urgent' | string;
  startDate?: string;
  dueDate?: string;
  eta?: string;
  createdAt?: string;
  source: TaskSourceType;
  sourceId: string;
  itemType?: WorkItemType;
  bugCode?: string;
  sourceMetadata?: Record<string, any>;
  remarks?: string;
  module?: string;
}

export function normalizeBug(bug: Bug): UnifiedTask {
  // Map BugStatus ('open' | 'in_progress' | 'fixed' | 'qa_verified' | 'reopened' | 'on_hold' | 'closed' | 'deferred')
  // to TaskStatus ('not_started' | 'in_progress' | 'in_review' | 'qa_analysis' | 'blocked' | 'completed' | 'cancelled')
  let mappedStatus: TaskStatus = 'in_progress';
  if (bug.status === 'open') {
    mappedStatus = 'not_started';
  } else if (bug.status === 'in_progress' || bug.status === 'reopened') {
    mappedStatus = 'in_progress';
  } else if (bug.status === 'fixed') {
    mappedStatus = 'in_review';
  } else if (bug.status === 'qa_verified' || bug.status === 'closed') {
    mappedStatus = 'completed';
  } else if (bug.status === 'on_hold' || bug.status === 'deferred') {
    mappedStatus = 'blocked';
  }

  const assigneeName = bug.assignee_name || bug.assignee?.full_name || 'Unassigned';

  return {
    id: `bug-${bug.id}`,
    title: bug.title,
    description: bug.description || '',
    project: bug.project_name || 'QA / Bug Tracking',
    assignee: assigneeName,
    status: mappedStatus,
    priority: bug.priority || 'high',
    dueDate: bug.eta || undefined,
    eta: bug.eta || undefined,
    createdAt: bug.created_at || undefined,
    source: 'bug',
    sourceId: String(bug.id),
    itemType: 'bug',
    bugCode: bug.bug_id,
    module: bug.module || undefined,
    sourceMetadata: {
      rawBug: bug,
      projectId: bug.project_id,
      assigneeId: bug.assignee_id,
      bugStatus: bug.status,
      developerStatus: bug.developer_status,
      evidenceUrl: bug.evidence_url,
    },
  };
}

export function normalizeFanamTask(task: Task): UnifiedTask {
  // Normalize backend status to TaskStatus
  const mappedStatus: TaskStatus = task.status || 'not_started';

  return {
    id: `fanam-${task.id}`,
    title: task.title,
    description: task.description || '',
    project: task.project_name || 'General / Internal',
    assignee: task.assignee_name || (task.assignees && task.assignees.length > 0 ? task.assignees.map(a => a.full_name).join(', ') : 'Unassigned'),
    status: mappedStatus,
    priority: task.priority || 'medium',
    startDate: task.start_date || undefined,
    dueDate: task.due_date || undefined,
    eta: task.due_date || undefined,
    createdAt: task.created_at || undefined,
    source: 'fanam',
    sourceId: String(task.id),
    itemType: 'task',
    sourceMetadata: {
      rawTask: task,
      projectId: task.project_id,
      assigneeId: task.assignee_id,
      assignees: task.assignees,
    },
  };
}

export function normalizeSharePointTask(pmTask: any): UnifiedTask {
  let mappedStatus: TaskStatus = 'in_progress';
  const st = (pmTask.status || '').toLowerCase();
  if (st.includes('complete') || st.includes('done')) {
    mappedStatus = 'completed';
  } else if (st.includes('yet to start') || st.includes('todo') || st.includes('pending') || st.includes('not started')) {
    mappedStatus = 'not_started';
  } else if (st.includes('review')) {
    mappedStatus = 'in_review';
  } else if (st.includes('qa') || st.includes('quality') || st.includes('test')) {
    mappedStatus = 'qa_analysis';
  } else if (st.includes('block') || st.includes('defer') || st.includes('delay')) {
    mappedStatus = 'blocked';
  }

  let mappedPriority = 'medium';
  if (pmTask.category === 'overdue') {
    mappedPriority = 'urgent';
  } else if (pmTask.category === 'due_today') {
    mappedPriority = 'high';
  }

  const rawId = pmTask.row_id || `${pmTask.project}-${pmTask.task}-${pmTask.assignee}`;

  return {
    id: `sp-${rawId}`,
    title: pmTask.task || 'Untitled SharePoint Task',
    description: pmTask.description !== '-' ? pmTask.description : '',
    project: pmTask.project || 'SharePoint Project',
    assignee: pmTask.assignee || 'Unassigned',
    status: mappedStatus,
    priority: mappedPriority,
    startDate: pmTask.start_date_str !== '-' ? pmTask.start_date_str : undefined,
    dueDate: pmTask.eta_str !== '-' ? pmTask.eta_str : undefined,
    eta: pmTask.eta_str !== '-' ? pmTask.eta_str : undefined,
    source: 'sharepoint_task',
    sourceId: String(rawId),
    itemType: 'task',
    remarks: pmTask.remarks !== '-' ? pmTask.remarks : undefined,
    module: pmTask.module !== '-' ? pmTask.module : undefined,
    sourceMetadata: {
      rawTask: pmTask,
      workbook: pmTask.sheet || pmTask.project,
      sheet: pmTask.sheet || 'Task Tracker',
      row: pmTask.row_id,
    },
  };
}

export const myWorkService = {
  async getUnifiedMyTasks(orgId?: number, _userEmail?: string, _userName?: string): Promise<{ tasks: UnifiedTask[]; lastSyncedAt: string; errors: { fanam?: string; bugs?: string; sharepoint?: string } }> {
    const errors: { fanam?: string; bugs?: string; sharepoint?: string } = {};
    let fanamNormalized: UnifiedTask[] = [];
    let bugsNormalized: UnifiedTask[] = [];
    let spNormalized: UnifiedTask[] = [];

    // 1. Fetch Native FANAM tasks
    try {
      if (orgId) {
        const res = await taskApi.myTasks(orgId);
        const rawArr = Array.isArray(res.data) ? res.data : [];
        fanamNormalized = rawArr.map(normalizeFanamTask);
      }
    } catch (err: any) {
      console.error('Failed to load native FANAM tasks:', err);
      errors.fanam = err?.response?.data?.detail || err?.message || 'Failed to fetch FANAM tasks';
    }

    // 2. Fetch assigned bugs for this employee
    try {
      const bugs = await bugsService.getBugs({ assigned_to_me: true });
      const rawBugs = Array.isArray(bugs) ? bugs : [];
      bugsNormalized = rawBugs.map(normalizeBug);
    } catch (err: any) {
      console.error('Failed to load assigned bugs:', err);
      errors.bugs = err?.response?.data?.detail || err?.message || 'Failed to fetch assigned bugs';
    }

    // 3. Fetch Project Manager / SharePoint Tasks
    try {
      // SharePoint data fetching disabled per user request
      spNormalized = [];
    } catch (err: any) {
      console.error('Failed to load SharePoint tasks:', err);
      errors.sharepoint = err?.response?.data?.detail || err?.message || 'Failed to fetch SharePoint tasks';
    }

    // 4. Deduplicate and combine
    const combined = [...fanamNormalized, ...bugsNormalized, ...spNormalized];
    const deduplicatedMap = new Map<string, UnifiedTask>();

    for (const item of combined) {
      const key = `${item.source}-${item.sourceId}`;
      if (!deduplicatedMap.has(key)) {
        deduplicatedMap.set(key, item);
      }
    }

    return {
      tasks: Array.from(deduplicatedMap.values()),
      lastSyncedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      errors,
    };
  },
};
