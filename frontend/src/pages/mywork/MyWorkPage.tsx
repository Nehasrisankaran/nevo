import { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../stores/authStore';
import { myWorkService, type UnifiedTask } from '../../services/myWorkService';
import { taskApi, projectApi, orgApi } from '../../services/api';
import type { TaskStatus, Priority } from '../../types';
import { PRIORITY_CONFIG, formatDate, KANBAN_COLUMNS, TASK_STATUS_CONFIG } from '../../utils';
import { Modal, Button, Input, Textarea, Select } from '../../components/ui';
import { toast } from '../../stores/notificationStore';
import { notificationApi } from '../../api/notificationApi';
import type { Notification } from '../../api/notificationApi';
import { bugsService } from '../../services/bugsService';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  Search,
  Layers,
  User,
  Calendar,
  MessageSquare,
  Link2,
  Plus,
  X,
  Check,
  Bell,
  Bug as BugIcon,
} from 'lucide-react';
import {
  DndContext, closestCenter, PointerSensor, useSensor, useSensors, useDroppable, DragOverlay,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

export default function MyWorkPage() {
  const { user, orgId } = useAuthStore();
  const userRole = (user?.role || '').toLowerCase();
  const canAddTask = Boolean(user && !['employee', 'intern'].includes(userRole));
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [itemTypeFilter, setItemTypeFilter] = useState<'all' | 'task' | 'bug'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | number | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [activeId, setActiveId] = useState<string | number | null>(null);

  const [reopenTaskInfo, setReopenTaskInfo] = useState<{ id: string | number; sourceId: string; targetStatus: TaskStatus } | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);

  const qc = useQueryClient();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const {
    data,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['unifiedMyTasks', orgId, user?.email, user?.full_name],
    queryFn: () => myWorkService.getUnifiedMyTasks(orgId ?? undefined, user?.email, user?.full_name),
  });

  const { data: notificationsData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationApi.list(false),
    refetchInterval: 3000,
  });

  const unreadTaskNotifs = (notificationsData?.data || []).filter(
    (n: Notification) => !n.is_read && (n.related_entity_type === 'task' || n.type === 'task_assigned' || n.type === 'task_updated')
  );

  const markNotifReadMutation = useMutation({
    mutationFn: (id: number) => notificationApi.markAsRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] })
  });

  const markAllNotifsReadMutation = useMutation({
    mutationFn: () => notificationApi.markAllAsRead(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] })
  });

  const tasks = data?.tasks || [];
  const selectedTask = selectedTaskId ? tasks.find(t => t.id === selectedTaskId) || null : null;
  const lastSyncedAt = data?.lastSyncedAt || '';
  const errorMsg = data?.errors?.fanam || '';

  const updateStatus = useMutation({
    mutationFn: async (variables: { id: string | number; newStatus?: TaskStatus | string; newPriority?: string; sourceId: string; reopen_reason?: string; itemType?: string }) => {
      if (variables.itemType === 'bug' || String(variables.id).startsWith('bug-')) {
        let bugStatus = 'in_progress';
        let devStatus = 'in_progress';
        if (variables.newStatus === 'not_started') {
          bugStatus = 'open';
          devStatus = 'open';
        } else if (variables.newStatus === 'in_progress') {
          bugStatus = 'in_progress';
          devStatus = 'in_progress';
        } else if (variables.newStatus === 'in_review') {
          bugStatus = 'fixed';
          devStatus = 'fixed';
        } else if (variables.newStatus === 'completed') {
          bugStatus = 'closed';
          devStatus = 'fixed';
        } else if (variables.newStatus === 'blocked') {
          bugStatus = 'on_hold';
          devStatus = 'on_hold';
        }
        await bugsService.updateBug(Number(variables.sourceId), {
          status: bugStatus,
          developer_status: devStatus,
          priority: variables.newPriority,
        });
        return;
      }

      const updates: any = {};
      if (variables.newStatus) {
        let s = variables.newStatus;
        if (s === 'todo') s = 'not_started';
        updates.status = s;
      }
      if (variables.newPriority) {
        updates.priority = variables.newPriority;
      }
      if (variables.reopen_reason) {
        updates.reopen_reason = variables.reopen_reason;
      }
      await taskApi.update(Number(variables.sourceId), updates);
      return;
    },
    onMutate: async (variables) => {
      await qc.cancelQueries({ queryKey: ['unifiedMyTasks'] });
      const previous = qc.getQueryData(['unifiedMyTasks', orgId, user?.email, user?.full_name]);
      qc.setQueryData(['unifiedMyTasks', orgId, user?.email, user?.full_name], (old: any) => {
        if (!old || !old.tasks) return old;
        return {
          ...old,
          tasks: old.tasks.map((t: UnifiedTask) => {
            if (t.id === variables.id) {
              const updated = { ...t };
              if (variables.newStatus) {
                let s = variables.newStatus as TaskStatus;
                if ((s as string) === 'todo') s = 'not_started';
                updated.status = s;
              }
              if (variables.newPriority) updated.priority = variables.newPriority;
              return updated;
            }
            return t;
          })
        };
      });
      return { previous };
    },
    onError: (err: any, _vars, context: { previous?: any } | undefined) => {
      if (context?.previous) {
        qc.setQueryData(['unifiedMyTasks', orgId, user?.email, user?.full_name], context.previous);
      }
      const detail = err.response?.data?.detail || err.response?.data?.message;
      const msg = typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map((d: any) => d.msg || JSON.stringify(d)).join(', ')
          : (detail ? JSON.stringify(detail) : 'Failed to update task.');
      setActionErrorMsg(msg);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['unifiedMyTasks'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['bugs'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    }
  });

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeTask = tasks.find((t) => t.id === active.id);
    if (!activeTask) return;

    const targetColId = over.id as string;
    
    let targetStatus: TaskStatus | undefined;
    if (KANBAN_COLUMNS.some((c) => c.status === targetColId)) {
      targetStatus = targetColId as TaskStatus;
    } else {
      const overTask = tasks.find(t => t.id === targetColId);
      if (overTask) {
        targetStatus = overTask.status;
      }
    }

    if (targetStatus && activeTask.status !== targetStatus) {
      if (activeTask.status === 'completed' && targetStatus !== 'completed') {
        const canReopen = ['team_lead', 'manager', 'admin', 'super_admin'].includes(user?.role || '');
        if (!canReopen) {
          setActionErrorMsg('You cannot reopen this task. Please contact your TL to perform this action.');
          return;
        }
        setReopenTaskInfo({ id: activeTask.id, sourceId: activeTask.sourceId, targetStatus });
        return;
      }
      updateStatus.mutate({ id: activeTask.id, newStatus: targetStatus, sourceId: activeTask.sourceId, itemType: activeTask.itemType });
    }
  };

  const handleConfirmReopen = () => {
    if (!reopenTaskInfo || !reopenReason.trim()) return;
    const taskObj = tasks.find(t => t.id === reopenTaskInfo.id);
    updateStatus.mutate({
      id: reopenTaskInfo.id,
      newStatus: reopenTaskInfo.targetStatus,
      sourceId: reopenTaskInfo.sourceId,
      reopen_reason: reopenReason,
      itemType: taskObj?.itemType,
    });
    setReopenTaskInfo(null);
    setReopenReason('');
  };

  // Helper to sort newest tasks to the top and older to the bottom
  const sortByNewestFirst = (a: UnifiedTask, b: UnifiedTask) => {
    // 1. Primary sort: Start Date (newest date first)
    const dateA = a.startDate || a.dueDate || a.createdAt || '';
    const dateB = b.startDate || b.dueDate || b.createdAt || '';
    if (dateA && dateB && dateA !== dateB) {
      return dateB.localeCompare(dateA);
    }
    if (dateA && !dateB) return -1;
    if (!dateA && dateB) return 1;

    // 2. Secondary sort: Created At (newest first)
    const createdA = a.createdAt || '';
    const createdB = b.createdAt || '';
    if (createdA && createdB && createdA !== createdB) {
      return createdB.localeCompare(createdA);
    }

    // 3. Fallback: ID (numeric descending)
    const idA = Number(a.sourceId) || 0;
    const idB = Number(b.sourceId) || 0;
    return idB - idA;
  };

  // Filter tasks and sort newest first
  const filteredTasks = tasks
    .filter((t) => {
      if (itemTypeFilter !== 'all') {
        const itemType = t.itemType || 'task';
        if (itemType !== itemTypeFilter) return false;
      }
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;

      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const titleMatch = t.title.toLowerCase().includes(q);
        const projMatch = t.project.toLowerCase().includes(q);
        const assigneeMatch = t.assignee.toLowerCase().includes(q);
        const bugCodeMatch = t.bugCode ? t.bugCode.toLowerCase().includes(q) : false;
        if (!titleMatch && !projMatch && !assigneeMatch && !bugCodeMatch) return false;
      }

      return true;
    })
    .sort(sortByNewestFirst);

  const todayStr = new Date().toDateString();

  const assignedBugs = tasks.filter((t) => t.itemType === 'bug');
  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const activeTasks = tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled');

  const overdueTasks = activeTasks.filter((t) => {
    if (!t.dueDate) return false;
    const due = new Date(t.dueDate);
    return due < new Date() && due.toDateString() !== todayStr;
  });

  const dueTodayTasks = activeTasks.filter((t) => {
    if (!t.dueDate) return false;
    const due = new Date(t.dueDate);
    return due.toDateString() === todayStr;
  });

  const upcomingTasks = activeTasks.filter((t) => {
    if (!t.dueDate) return true;
    const due = new Date(t.dueDate);
    return due > new Date() && due.toDateString() !== todayStr;
  });

  const groupedTasks = {
    today: filteredTasks.filter((t) => {
      if (t.status === 'completed') return false;
      if (!t.dueDate) return false;
      return new Date(t.dueDate).toDateString() === todayStr;
    }),
    overdue: filteredTasks.filter((t) => {
      if (t.status === 'completed') return false;
      if (!t.dueDate) return false;
      const due = new Date(t.dueDate);
      return due < new Date() && due.toDateString() !== todayStr;
    }),
    upcoming: filteredTasks.filter((t) => {
      if (t.status === 'completed') return false;
      if (!t.dueDate) return true;
      const due = new Date(t.dueDate);
      return due > new Date() && due.toDateString() !== todayStr;
    }),
    completed: filteredTasks.filter((t) => t.status === 'completed'),
  };

  return (
    <div className="w-full px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">MY WORK</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Good morning, <span className="font-semibold text-slate-800">{user?.full_name || 'User'}</span>. Track and manage your tasks, progress, and upcoming deadlines.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {lastSyncedAt && (
            <span className="text-xs text-slate-400 font-mono">Synced {lastSyncedAt}</span>
          )}
          <button
            onClick={() => refetch()}
            disabled={isRefetching}
            className="px-3.5 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-medium text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw size={14} className={isRefetching ? 'animate-spin text-blue-600' : ''} />
            <span>Refresh</span>
          </button>
          {canAddTask && (
            <Button
              variant="primary"
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-3.5 py-2 rounded-lg shadow-xs cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Task</span>
            </Button>
          )}
        </div>
      </div>

      {/* Unread Task Notifications Alert */}
      {unreadTaskNotifs.length > 0 && (
        <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/90 rounded-2xl shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm mt-0.5 sm:mt-0">
                <Bell size={18} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <span>You have {unreadTaskNotifs.length} new or unread task update{unreadTaskNotifs.length > 1 ? 's' : ''}</span>
                  <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping inline-block" />
                </h4>
                <div className="mt-1 space-y-1">
                  {unreadTaskNotifs.slice(0, 3).map((n: Notification) => (
                    <div key={n.id} className="text-xs text-slate-600 flex items-center gap-1.5">
                      <span className="font-semibold text-blue-700">·</span>
                      <span>{n.message}</span>
                      <button
                        onClick={() => markNotifReadMutation.mutate(n.id)}
                        className="text-[11px] text-blue-600 hover:text-blue-800 underline ml-1 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  ))}
                  {unreadTaskNotifs.length > 3 && (
                    <p className="text-[11px] text-slate-400">
                      +{unreadTaskNotifs.length - 3} more updates
                    </p>
                  )}
                </div>
              </div>
            </div>

            <Button
              size="sm"
              variant="secondary"
              onClick={() => markAllNotifsReadMutation.mutate()}
              loading={markAllNotifsReadMutation.isPending}
              className="text-xs self-end sm:self-center font-medium bg-white hover:bg-slate-50 border-blue-200 text-blue-700"
            >
              Mark all as read
            </Button>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {errorMsg && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-amber-600" />
            <span>Notice: {errorMsg}</span>
          </div>
          <button onClick={() => refetch()} className="font-bold underline text-amber-900 hover:text-amber-700">
            Retry
          </button>
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-amber-600 uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <Clock size={14} /> Today
          </span>
          <div className="text-2xl font-bold text-slate-900">{dueTodayTasks.length}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">Tasks due today</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <Layers size={14} /> Upcoming
          </span>
          <div className="text-2xl font-bold text-slate-900">{upcomingTasks.length}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">Scheduled upcoming</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-red-600 uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <AlertCircle size={14} /> Overdue
          </span>
          <div className="text-2xl font-bold text-red-700">{overdueTasks.length}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">Requires attention</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-rose-600 uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <BugIcon size={14} /> Assigned Bugs
          </span>
          <div className="text-2xl font-bold text-rose-700">{assignedBugs.length}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">QA & defect fixes</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <CheckCircle2 size={14} /> Completed
          </span>
          <div className="text-2xl font-bold text-emerald-700">{completedTasks.length}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">Finished items</p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search title, bug ID, project..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              value={itemTypeFilter}
              onChange={(e) => setItemTypeFilter(e.target.value as any)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">All Types (Tasks & Bugs)</option>
              <option value="task">Tasks Only</option>
              <option value="bug">Bugs Only</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">All Statuses</option>
              {KANBAN_COLUMNS.map((col) => (
                <option key={col.status} value={col.status}>
                  {col.label}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent / Overdue</option>
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
          </div>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>List View</span>
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
                viewMode === 'kanban' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>Kanban Board</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center animate-pulse space-y-4">
          <div className="h-6 bg-slate-200 rounded w-1/4 mx-auto"></div>
          <div className="h-4 bg-slate-200 rounded w-1/3 mx-auto"></div>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <CheckCircle2 size={40} className="text-emerald-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">You are all caught up!</h3>
          <p className="text-sm text-slate-500 mt-1">No tasks need your attention right now.</p>
          {canAddTask && (
            <Button
              variant="primary"
              onClick={() => setIsCreateModalOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2 rounded-lg shadow-xs"
            >
              <Plus size={14} />
              <span>Create Task</span>
            </Button>
          )}
        </div>
      ) : viewMode === 'kanban' ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div className="flex gap-4 overflow-x-auto pb-4 items-start">
            {KANBAN_COLUMNS.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.status);
              return (
                <KanbanColumn
                  key={col.status}
                  id={col.status}
                  title={col.label}
                  dot={col.dot}
                  color={col.color}
                  tasks={colTasks}
                  onSelect={(task) => setSelectedTaskId(task.id)}
                />
              );
            })}
          </div>
          <DragOverlay>
            {activeId ? (
              <DraggableUnifiedTaskCard
                task={tasks.find(t => t.id === activeId)!}
                onSelect={() => {}}
                isOverlay
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="space-y-6">
          {groupedTasks.today.length > 0 && (
            <TaskGroupSection title="TODAY" count={groupedTasks.today.length} color="amber">
              {groupedTasks.today.map((task) => (
                <TaskRowCard key={task.id} task={task} onSelect={() => setSelectedTaskId(task.id)} />
              ))}
            </TaskGroupSection>
          )}

          {groupedTasks.overdue.length > 0 && (
            <TaskGroupSection title="OVERDUE" count={groupedTasks.overdue.length} color="red">
              {groupedTasks.overdue.map((task) => (
                <TaskRowCard key={task.id} task={task} onSelect={() => setSelectedTaskId(task.id)} />
              ))}
            </TaskGroupSection>
          )}

          {groupedTasks.upcoming.length > 0 && (
            <TaskGroupSection title="UPCOMING" count={groupedTasks.upcoming.length} color="slate">
              {groupedTasks.upcoming.map((task) => (
                <TaskRowCard key={task.id} task={task} onSelect={() => setSelectedTaskId(task.id)} />
              ))}
            </TaskGroupSection>
          )}

          {groupedTasks.completed.length > 0 && (
            <TaskGroupSection title="COMPLETED" count={groupedTasks.completed.length} color="emerald">
              {groupedTasks.completed.map((task) => (
                <TaskRowCard key={task.id} task={task} onSelect={() => setSelectedTaskId(task.id)} />
              ))}
            </TaskGroupSection>
          )}
        </div>
      )}

      {/* Reopen Task Dialog */}
      <Modal
        open={!!reopenTaskInfo}
        onClose={() => { setReopenTaskInfo(null); setReopenReason(''); }}
        title="Reopen Task"
      >
        <div className="p-6">
          <p className="text-sm text-slate-600 mb-4">
            This task has already been marked as completed. Please provide a reason for reopening it.
          </p>
          <Textarea
            label="Reason"
            placeholder="e.g. Needs rework on..."
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-3 mt-6">
            <Button variant="ghost" onClick={() => { setReopenTaskInfo(null); setReopenReason(''); }}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirmReopen}
              disabled={!reopenReason.trim()}
            >
              Reopen Task
            </Button>
          </div>
        </div>
      </Modal>

      {/* Error Message Dialog */}
      <Modal
        open={!!actionErrorMsg}
        onClose={() => setActionErrorMsg(null)}
        title="Action Denied"
      >
        <div className="p-6">
          <p className="text-sm text-slate-700 mb-6">{actionErrorMsg}</p>
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setActionErrorMsg(null)}>
              OK
            </Button>
          </div>
        </div>
      </Modal>

      {/* Task Drawer */}
      {selectedTask && (
        <UnifiedTaskDrawer task={selectedTask} onClose={() => setSelectedTaskId(null)} />
      )}

      {/* Create Task Modal */}
      {canAddTask && (
        <CreateMyWorkTaskModal
          open={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          orgId={orgId}
          user={user}
        />
      )}
    </div>
  );
}

function KanbanColumn({
  id,
  title,
  dot,
  color,
  tasks,
  onSelect,
}: {
  id: string;
  title: string;
  dot: string;
  color: string;
  tasks: UnifiedTask[];
  onSelect: (t: UnifiedTask) => void;
}) {
  const { setNodeRef } = useDroppable({ id });

  return (
    <div className="flex-shrink-0 w-72 flex flex-col">
      {/* Column header */}
      <div className="flex items-center gap-2 mb-3 px-1">
        <span className={`w-2 h-2 rounded-full ${dot}`} />
        <span className={`text-xs font-semibold uppercase tracking-wide ${color}`}>{title}</span>
        <span className="text-xs text-slate-400 bg-slate-100 rounded-full px-2 py-0.5 ml-auto">{tasks.length}</span>
      </div>

      {/* Droppable column */}
      <div ref={setNodeRef} className="space-y-2.5 min-h-[480px] p-2.5 rounded-xl bg-slate-50/80 border border-slate-200">
        <SortableContext id={id} items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No tasks
            </div>
          ) : (
            tasks.map((task) => (
              <DraggableUnifiedTaskCard key={task.id} task={task} onSelect={() => onSelect(task)} />
            ))
          )}
        </SortableContext>
      </div>
    </div>
  );
}

function DraggableUnifiedTaskCard({ task, onSelect, isOverlay }: { task: UnifiedTask; onSelect: () => void; isOverlay?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const isBug = task.itemType === 'bug';
  const bugCode = task.bugCode;
  const rawTask = task.sourceMetadata?.rawTask;
  const isReopened = Boolean(rawTask?.is_reopened);
  const reworkCount = rawTask?.rework_count;
  const taskNumber = rawTask?.project_task_number;
  const priorityKey = (task.priority?.toLowerCase() || 'medium') as Priority;
  const pc = PRIORITY_CONFIG[priorityKey] || PRIORITY_CONFIG.medium;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging && !isOverlay ? 0.3 : 1,
    touchAction: 'none',
  };

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onSelect}
      className={`bg-white border rounded-xl p-3.5 cursor-pointer select-none space-y-2 transition-all ${
        isBug ? 'border-rose-200 bg-gradient-to-br from-rose-50/20 to-white hover:border-rose-400' : 'border-slate-200 hover:border-blue-200'
      } ${
        isOverlay
          ? 'shadow-xl scale-105 border-blue-300 ring-2 ring-blue-500/20'
          : 'hover:shadow-md group'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            {isBug ? (
              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded flex items-center gap-1 whitespace-nowrap">
                <BugIcon size={11} className="text-rose-600" />
                {bugCode || 'BUG'}
              </span>
            ) : taskNumber ? (
              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded whitespace-nowrap">
                #{taskNumber}
              </span>
            ) : null}
            <p className="text-sm font-medium text-slate-800 group-hover:text-blue-700 transition-colors leading-snug line-clamp-2">
              {task.title}
            </p>
          </div>
          {isReopened && (
            <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded w-fit flex items-center gap-1 border border-amber-200 mt-0.5">
              <RefreshCw size={10} /> REWORK #{reworkCount || 1}
            </span>
          )}
        </div>
        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold flex-shrink-0 ${pc.color} ${pc.bg}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${pc.dot}`} />
          {pc.label}
        </span>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
        <span className={`font-semibold px-1.5 py-0.5 rounded truncate max-w-[140px] ${isBug ? 'text-rose-800 bg-rose-50/80 border border-rose-100' : 'text-slate-700 bg-slate-100'}`}>
          {task.project}
        </span>
        {task.dueDate && (
          <span className="font-mono text-slate-400 text-[10px]">{formatDate(task.dueDate)}</span>
        )}
      </div>
    </div>
  );
}

function TaskGroupSection({
  title,
  count,
  color,
  children,
}: {
  title: string;
  count: number;
  color: 'amber' | 'red' | 'slate' | 'emerald';
  children: React.ReactNode;
}) {
  const colorMap = {
    amber: 'text-amber-800 bg-amber-50 border-amber-200',
    red: 'text-red-800 bg-red-50 border-red-200',
    slate: 'text-slate-800 bg-slate-100 border-slate-200',
    emerald: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className={`px-2.5 py-0.5 rounded text-xs font-bold uppercase tracking-wider border ${colorMap[color]}`}>
          {title} ({count})
        </span>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs divide-y divide-slate-100">
        {children}
      </div>
    </div>
  );
}

function TaskRowCard({ task, onSelect }: { task: UnifiedTask; onSelect: () => void }) {
  const isCompleted = task.status === 'completed';
  const isBug = task.itemType === 'bug';
  const bugCode = task.bugCode;
  const colDef = KANBAN_COLUMNS.find((c) => c.status === task.status);
  const statusLabel = colDef?.label || (task.status ? String(task.status).replace('_', ' ') : 'To Do');
  const statusDot = colDef?.dot || 'bg-slate-400';
  const priorityKey = (task.priority?.toLowerCase() || 'medium') as Priority;
  const pc = PRIORITY_CONFIG[priorityKey] || PRIORITY_CONFIG.medium;

  return (
    <div
      onClick={onSelect}
      className={`p-4 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group ${
        isBug ? 'hover:bg-rose-50/40 bg-rose-50/10' : 'hover:bg-slate-50/80'
      }`}
    >
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <div className="mt-0.5">
          <div
            className={`w-4 h-4 rounded-full border flex items-center justify-center ${
              isCompleted
                ? 'bg-emerald-500 border-emerald-600 text-white'
                : isBug
                ? 'border-rose-300 text-rose-500 group-hover:border-rose-500'
                : 'border-slate-300 group-hover:border-blue-500'
            }`}
          >
            {isCompleted ? <CheckCircle2 size={12} /> : isBug ? <BugIcon size={10} /> : null}
          </div>
        </div>

        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            {isBug ? (
              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded flex items-center gap-1 whitespace-nowrap">
                <BugIcon size={11} className="text-rose-600" />
                {bugCode || 'BUG'}
              </span>
            ) : null}
            <h4
              className={`text-sm font-semibold truncate ${
                isCompleted
                  ? 'line-through text-slate-400'
                  : isBug
                  ? 'text-slate-900 group-hover:text-rose-700'
                  : 'text-slate-900 group-hover:text-blue-700'
              }`}
            >
              {task.title}
            </h4>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
            <span className={`font-medium px-2 py-0.5 rounded text-[11px] ${isBug ? 'text-rose-800 bg-rose-50 border border-rose-100' : 'text-slate-700 bg-slate-100'}`}>
              {task.project}
            </span>
            {task.module && <span className="text-slate-400">Module: {task.module}</span>}
            {task.assignee && (
              <span className="flex items-center gap-1 text-slate-600">
                <User size={12} className="text-slate-400" />
                {task.assignee}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs font-medium self-end sm:self-auto shrink-0 flex-wrap">
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${colDef?.bg || 'bg-slate-50 text-slate-700 border-slate-200'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
          {statusLabel}
        </span>

        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${pc.color} ${pc.bg}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${pc.dot}`} />
          {pc.label.toUpperCase()}
        </span>

        {task.dueDate && (
          <span className="font-mono text-slate-600 flex items-center gap-1">
            <Calendar size={12} className="text-slate-400" />
            {formatDate(task.dueDate)}
          </span>
        )}

        <button className="text-blue-600 font-semibold hover:underline text-[11px]">Details</button>
      </div>
    </div>
  );
}

function UnifiedTaskDrawer({ task, onClose }: { task: UnifiedTask; onClose: () => void }) {
  const qc = useQueryClient();
  const isBug = task.itemType === 'bug';
  const bugCode = task.bugCode;

  const updateStatus = useMutation({
    mutationFn: async (newStatus: TaskStatus) => {
      if (isBug) {
        let bugStatus = 'in_progress';
        let devStatus = 'in_progress';
        if (newStatus === 'not_started') {
          bugStatus = 'open';
          devStatus = 'open';
        } else if (newStatus === 'in_progress') {
          bugStatus = 'in_progress';
          devStatus = 'in_progress';
        } else if (newStatus === 'in_review') {
          bugStatus = 'fixed';
          devStatus = 'fixed';
        } else if (newStatus === 'completed') {
          bugStatus = 'closed';
          devStatus = 'fixed';
        } else if (newStatus === 'blocked') {
          bugStatus = 'on_hold';
          devStatus = 'on_hold';
        }
        await bugsService.updateBug(Number(task.sourceId), {
          status: bugStatus,
          developer_status: devStatus,
        });
        return;
      }

      let dbStatus = newStatus;
      if ((dbStatus as string) === 'todo') dbStatus = 'not_started';
      await taskApi.update(Number(task.sourceId), { status: dbStatus });
      return;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['unifiedMyTasks'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['bugs'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const { data: comments = [] } = useQuery({
    queryKey: ['comments', task.source, task.sourceId],
    queryFn: async () => {
      if (isBug) {
        const bugData = await bugsService.getBug(task.sourceId);
        return (bugData.comments || []).map((c: any) => ({
          id: c.id,
          user: { full_name: c.author?.full_name || c.author_name || 'User' },
          content: c.content,
          created_at: c.created_at,
        }));
      }
      return (await taskApi.comments(Number(task.sourceId))).data;
    },
    enabled: !!task.sourceId,
  });

  const { data: dependencies = [] } = useQuery({
    queryKey: ['dependencies', task.sourceId],
    queryFn: async () => (await taskApi.dependencies(Number(task.sourceId))).data,
    enabled: !isBug && !!task.sourceId,
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white h-full shadow-2xl p-6 flex flex-col justify-between overflow-y-auto">
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              {isBug ? (
                <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded flex items-center gap-1">
                  <BugIcon size={12} className="text-rose-600" />
                  {bugCode || 'BUG'}
                </span>
              ) : null}
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{task.project}</span>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 text-sm font-bold px-2 py-1 rounded-md"
            >
              ✕ Close
            </button>
          </div>

          <div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">{task.title}</h2>
            <div className="text-sm text-slate-700 leading-relaxed p-4 bg-slate-50 border border-slate-100 rounded-lg min-h-[60px] overflow-hidden">
              {task.description ? (
                <div className="prose prose-sm prose-slate max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:p-3 [&_pre]:rounded-lg [&_code]:bg-slate-200/80 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs [&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:italic [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-200 [&_th]:p-2 [&_th]:bg-slate-100 [&_td]:border [&_td]:border-slate-200 [&_td]:p-2">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{task.description}</ReactMarkdown>
                </div>
              ) : (
                <span className="text-slate-400 italic">No description provided.</span>
              )}
            </div>
          </div>

          {dependencies.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Link2 size={14} className="text-blue-500" />
                Dependencies
              </h3>
              <div className="space-y-1">
                {dependencies.map((dep: any) => (
                  <div key={dep.id} className="text-xs p-2 bg-slate-50 border border-slate-100 rounded flex justify-between">
                    <span className="text-slate-600">
                      {dep.dependency_type === 'blocks' ? 'Blocks:' : 'Blocked by:'}
                    </span>
                    <span className="font-semibold text-slate-800 truncate ml-2">
                      {dep.dependency_type === 'blocks' ? dep.target_task.title : dep.source_task.title}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500 font-medium">Assignee</span>
              <span className="font-semibold text-slate-800">{task.assignee}</span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-100 items-center">
              <span className="text-slate-500 font-medium">Status</span>
              <select
                value={task.status}
                onChange={(e) => updateStatus.mutate(e.target.value as TaskStatus)}
                className="bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold rounded-md px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                disabled={updateStatus.isPending}
              >
                {KANBAN_COLUMNS.map((col) => (
                  <option key={col.status} value={col.status}>
                    {col.label}
                  </option>
                ))}
                {task.status === 'cancelled' && (
                  <option value="cancelled">Cancelled</option>
                )}
              </select>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500 font-medium">Start Date</span>
              <span className="font-mono text-slate-700">{task.startDate || '-'}</span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500 font-medium">Due Date / ETA</span>
              <span className="font-mono text-slate-700">{task.dueDate || task.eta || '-'}</span>
            </div>
          </div>

          {comments.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <MessageSquare size={14} className="text-blue-500" />
                Comments ({comments.length})
              </h3>
              <div className="space-y-3">
                {comments.map((comment: any) => (
                  <div key={comment.id} className="bg-slate-50 p-3 rounded-lg border border-slate-100 text-xs">
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-semibold text-slate-800">{comment.user.full_name}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(comment.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-slate-600 leading-relaxed text-xs prose prose-xs prose-slate max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{comment.content}</ReactMarkdown>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="pt-4 mt-6 border-t border-slate-100">
          <button
            onClick={onClose}
            className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-sm font-semibold transition-colors"
          >
            Close Drawer
          </button>
        </div>
      </div>
    </div>
  );
}

function MultiSelectAssignee({
  value,
  options,
  onChange,
}: {
  value: string[];
  options: { label: string; value: string }[];
  onChange: (v: string[]) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOptions = options.filter(o => value.includes(o.value));

  return (
    <div className="relative w-full">
      <div
        className="min-h-[38px] p-1.5 border border-slate-200 rounded-lg bg-slate-50 flex flex-wrap gap-1.5 items-center focus-within:ring-1 focus-within:ring-blue-400 focus-within:bg-white cursor-pointer transition-colors"
        onClick={() => setIsOpen(!isOpen)}
      >
        {selectedOptions.length === 0 ? <span className="text-xs text-slate-400 px-2 py-0.5">Select assignees...</span> : null}
        {selectedOptions.map(opt => (
          <span key={opt.value} className="bg-white text-blue-700 border border-blue-200 text-xs px-2 py-0.5 rounded flex items-center gap-1 font-medium shadow-xs">
            {opt.label}
            <X size={12} className="text-slate-400 hover:text-blue-900 cursor-pointer" onClick={(e) => {
              e.stopPropagation();
              onChange(value.filter(v => v !== opt.value));
            }} />
          </span>
        ))}
      </div>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute top-full left-0 mt-1 w-full bg-white border border-slate-200 shadow-xl rounded-lg max-h-56 overflow-y-auto z-50 py-1">
            {options.map(opt => {
              const isSelected = value.includes(opt.value);
              return (
                <div
                  key={opt.value}
                  className={`px-3 py-2 text-xs flex items-center justify-between cursor-pointer hover:bg-slate-50 ${isSelected ? 'font-semibold text-blue-600 bg-blue-50/50' : 'text-slate-700'}`}
                  onClick={() => {
                    if (isSelected) {
                      onChange(value.filter(v => v !== opt.value));
                    } else {
                      onChange([...value, opt.value]);
                    }
                  }}
                >
                  <span>{opt.label}</span>
                  {isSelected && <Check size={14} className="text-blue-600" />}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function CreateMyWorkTaskModal({
  open,
  onClose,
  orgId,
  user,
}: {
  open: boolean;
  onClose: () => void;
  orgId?: number | null;
  user: any;
}) {
  const qc = useQueryClient();
  const todayStr = new Date().toISOString().split('T')[0];

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      const res = await projectApi.list(orgId);
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: !!orgId && open,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      const res = await orgApi.employees(orgId);
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: !!orgId && open,
  });

  const currentEmployee = employees.find(
    (e: any) => e.user_id === user?.id || (user?.email && e.email?.toLowerCase() === user.email.toLowerCase())
  );

  const [form, setForm] = useState({
    title: '',
    description: '',
    project_id: '',
    priority: 'medium' as Priority,
    status: 'not_started' as TaskStatus,
    start_date: todayStr,
    due_date: todayStr,
    assignee_ids: [] as number[],
  });

  useEffect(() => {
    if (open) {
      const initialProjectId = projects.length > 0 ? String(projects[0].id) : '';
      const initialAssignees = currentEmployee ? [currentEmployee.id] : [];
      setForm({
        title: '',
        description: '',
        project_id: initialProjectId,
        priority: 'medium',
        status: 'not_started',
        start_date: todayStr,
        due_date: todayStr,
        assignee_ids: initialAssignees,
      });
    }
  }, [open, projects, currentEmployee]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!form.project_id) {
        throw new Error('Please select a project');
      }
      return taskApi.create(Number(form.project_id), {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        priority: form.priority,
        status: form.status,
        start_date: form.start_date || undefined,
        due_date: form.due_date || undefined,
        assignee_ids: form.assignee_ids.length > 0 ? form.assignee_ids : (currentEmployee ? [currentEmployee.id] : null),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['unifiedMyTasks'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Task created successfully');
      onClose();
    },
    onError: (err: any) => {
      const detail = err.response?.data?.detail || err.message || 'Failed to create task';
      toast.error(detail);
    },
  });

  const update = (key: string, val: any) => setForm(f => ({ ...f, [key]: val }));

  return (
    <Modal open={open} onClose={onClose} title="Add New Task" size="lg">
      <div className="px-6 py-5 space-y-4">
        <Input
          id="mywork-task-title"
          label="Task Title *"
          placeholder="e.g. Review deliverables / Conduct performance appraisals"
          value={form.title}
          onChange={e => update('title', e.target.value)}
          autoFocus
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Project *</label>
            {projects.length === 0 ? (
              <p className="text-xs text-amber-600 bg-amber-50 p-2 rounded-lg border border-amber-200">
                No active projects found. Please create a project first.
              </p>
            ) : (
              <Select
                id="mywork-task-project"
                value={form.project_id}
                onChange={e => update('project_id', e.target.value)}
              >
                <option value="">Select Project</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Assignee(s) <span className="text-[11px] font-normal text-slate-400">(Defaults to you)</span>
            </label>
            <MultiSelectAssignee
              value={form.assignee_ids.map(String)}
              options={employees.map((e: any) => ({
                label: `${e.full_name}${e.id === currentEmployee?.id ? ' (You)' : ''}`,
                value: String(e.id),
              }))}
              onChange={vals => update('assignee_ids', vals.map(Number))}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Select
            id="mywork-task-status"
            label="Status"
            value={form.status}
            onChange={e => update('status', e.target.value)}
          >
            {Object.entries(TASK_STATUS_CONFIG).map(([val, cfg]) => (
              <option key={val} value={val}>
                {cfg.label}
              </option>
            ))}
          </Select>

          <Select
            id="mywork-task-priority"
            label="Priority"
            value={form.priority}
            onChange={e => update('priority', e.target.value)}
          >
            {Object.entries(PRIORITY_CONFIG).map(([val, cfg]) => (
              <option key={val} value={val}>
                {cfg.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            id="mywork-task-start"
            label="Start Date"
            type="date"
            value={form.start_date}
            onChange={e => update('start_date', e.target.value)}
          />
          <Input
            id="mywork-task-due"
            label="Due Date"
            type="date"
            value={form.due_date}
            onChange={e => update('due_date', e.target.value)}
          />
        </div>

        <Textarea
          id="mywork-task-desc"
          label="Description"
          placeholder="Add deliverable notes, objectives, or instructions..."
          rows={3}
          value={form.description}
          onChange={e => update('description', e.target.value)}
        />

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            onClick={() => mutation.mutate()}
            disabled={!form.title.trim() || !form.project_id}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold"
          >
            Create Task
          </Button>
        </div>
      </div>
    </Modal>
  );
}
