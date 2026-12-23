import { api } from './api';
import type { Bug, BugCommentCreate, BugComment } from '../types';

export const bugsService = {
  getBugs: (params?: { task_id?: number; project_id?: number; status?: string; assignee_id?: number; assigned_to_me?: boolean }) => 
    api.get('/bugs', { params }).then(res => res.data as Bug[]),

  getTestableTasks: () => 
    api.get('/bugs/testable-tasks').then(res => res.data),

  getBug: (id: string | number) => 
    api.get(`/bugs/${id}`).then(res => res.data as Bug),

  createBug: (data: any) => 
    api.post('/bugs', data).then(res => res.data as Bug),

  updateBug: (id: string | number, data: any) => 
    api.patch(`/bugs/${id}`, data).then(res => res.data as Bug),

  addComment: (bugId: string | number, data: BugCommentCreate) => 
    api.post(`/bugs/${bugId}/comments`, data).then(res => res.data as BugComment),

  deleteBug: (id: string | number) => 
    api.delete(`/bugs/${id}`).then(res => res.data),
};
