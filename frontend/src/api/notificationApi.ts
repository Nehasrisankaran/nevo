import { api } from '../services/api';

export interface Notification {
  id: number;
  user_id: number;
  title: string;
  message?: string;
  type: string;
  is_read: boolean;
  related_entity_id?: number;
  related_entity_type?: string;
  created_at: string;
}

export const notificationApi = {
  list: (unreadOnly = false) => api.get<Notification[]>(`/notifications?unread_only=${unreadOnly}`),
  markAsRead: (id: number) => api.put<Notification>(`/notifications/${id}/read`),
  markAllAsRead: () => api.post(`/notifications/read-all`),
};
