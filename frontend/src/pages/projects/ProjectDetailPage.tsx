import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../stores/authStore';
import { projectApi, taskApi, orgApi } from '../../services/api';
import type { Project, Task, TaskStatus, Priority } from '../../types';
import {
  Button, Badge, ProgressBar, Avatar, EmptyState, Modal, Input, Textarea, Select, Skeleton,
} from '../../components/ui';
import KanbanBoard from '../../features/kanban/KanbanBoard';
import TaskDetailDrawer from '../../features/tasks/TaskDetailDrawer';
import ProjectCalendarView from '../../features/projects/ProjectCalendarView';
import ProjectTimelineView from '../../features/projects/ProjectTimelineView';
import ProjectGanttView from '../../features/projects/ProjectGanttView';
import ProjectMilestonesView from '../../features/projects/ProjectMilestonesView';
import ProjectQATab from '../../features/projects/ProjectQATab';
import { PROJECT_STATUS_CONFIG, PRIORITY_CONFIG, TASK_STATUS_CONFIG, formatDate, getProjectProgress } from '../../utils';
import { Plus, Kanban, List, CheckCircle2, ArrowLeft, Calendar as CalendarIcon, GanttChart, Diamond, Edit, X, Check, ShieldCheck, Search } from 'lucide-react';
import EditProjectModal from './EditProjectModal';

function MultiSelectAssignee({ value, options, onChange }: { value: string[], options: { label: string, value: string }[], onChange: (v: string[]) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOptions = options.filter(o => value.includes(o.value));

  return (
    <div className="relative w-full">
      <div
        className="min-h-[38px] p-1.5 border border-slate-200 rounded-lg bg-slate-50 flex flex-wrap gap-1.5 items-center focus-within:ring-1 focus-within:ring-blue-400 focus-within:bg-white cursor-pointer transition-colors"
        onClick={() => setIsOpen(!isOpen)}
      >
        {selectedOptions.length === 0 ? <span className="text-sm text-slate-400 px-2 py-0.5">Select assignees...</span> : null}
        {selectedOptions.map(opt => (
          <span key={opt.value} className="bg-white text-blue-700 border border-blue-200 text-xs px-2 py-1 rounded flex items-center gap-1.5 font-medium shadow-sm">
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
                  className={`px-3 py-2 text-sm cursor-pointer hover:bg-slate-50 flex items-center justify-between ${isSelected ? 'bg-blue-50/50 text-blue-700 font-medium' : 'text-slate-700'}`}
                  onClick={() => {
                    if (isSelected) onChange(value.filter(v => v !== opt.value));
                    else onChange([...value, opt.value]);
                  }}
                >
                  {opt.label}
                  {isSelected && <Check size={14} className="text-blue-600" />}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function CreateTaskModal({
  open, onClose, projectId, defaultStatus, defaultDate,
}: {
  open: boolean; onClose: () => void; projectId: number; defaultStatus: TaskStatus; defaultDate?: string;
}) {
  const { orgId } = useAuthStore();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    title: '', description: '', priority: 'medium' as Priority,
    status: defaultStatus, due_date: defaultDate || '', start_date: defaultDate || '', assignee_ids: [] as number[],
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees', orgId],
    queryFn: async () => { const r = await orgApi.employees(orgId!); return r.data; },
    enabled: !!orgId,
  });

  const mutation = useMutation({
    mutationFn: () => taskApi.create(projectId, {
      ...form,
      assignee_ids: form.assignee_ids.length > 0 ? form.assignee_ids : null,
      due_date: form.due_date || null,
      start_date: form.start_date || null,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      qc.invalidateQueries({ queryKey: ['calendar', projectId] });
      qc.invalidateQueries({ queryKey: ['unifiedMyTasks'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
      setForm({ title: '', description: '', priority: 'medium', status: defaultStatus, due_date: '', start_date: '', assignee_ids: [] });
    },
  });

  const update = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  return (
    <Modal open={open} onClose={onClose} title="Create task">
      <div className="px-6 py-5 space-y-4">
        <Input id="task-title" label="Title *" placeholder="What needs to be done?" value={form.title} onChange={e => update('title', e.target.value)} autoFocus />
        <Textarea id="task-desc" label="Description" placeholder="More details..." rows={3} value={form.description} onChange={e => update('description', e.target.value)} />
        <div className="grid grid-cols-2 gap-4">
          <Select id="task-status" label="Status" value={form.status} onChange={e => update('status', e.target.value)}>
            {Object.entries(TASK_STATUS_CONFIG).map(([v, c]) => <option key={v} value={v}>{c.label}</option>)}
          </Select>
          <Select id="task-priority" label="Priority" value={form.priority} onChange={e => update('priority', e.target.value)}>
            {Object.entries(PRIORITY_CONFIG).map(([v, c]) => <option key={v} value={v}>{c.label}</option>)}
          </Select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Assignees</label>
          <MultiSelectAssignee
            value={form.assignee_ids.map(String)}
            options={(employees as any[]).map(e => ({ label: e.full_name, value: String(e.id) }))}
            onChange={(vals) => update('assignee_ids', vals.map(Number) as any)}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input id="task-start" label="Start date" type="date" value={form.start_date} onChange={e => update('start_date', e.target.value)} />
          <Input id="task-due" label="Due date" type="date" value={form.due_date} onChange={e => update('due_date', e.target.value)} />
        </div>
        <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={mutation.isPending} onClick={() => mutation.mutate()} disabled={!form.title.trim()}>
            Create Task
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ListViewRow({ task, onSelect }: { task: Task; onSelect: () => void }) {
  const pc = PRIORITY_CONFIG[task.priority];
  const sc = TASK_STATUS_CONFIG[task.status];
  return (
    <tr onClick={onSelect} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/60 cursor-pointer border-b border-slate-100 dark:border-slate-800 last:border-0 transition-colors group">
      <td className="px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors max-w-xs truncate flex items-center gap-2">
        {task.project_task_number && (
          <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded-md whitespace-nowrap">
            #{task.project_task_number}
          </span>
        )}
        <span className="truncate">{task.title}</span>
      </td>
      <td className="px-4 py-3">
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${sc.bg} ${sc.color}`}>{sc.label}</span>
      </td>
      <td className="px-4 py-3">
        <span className={`text-xs font-semibold flex items-center gap-1.5 ${pc.color.split(' ')[0]}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${pc.dot}`} />{pc.label}
        </span>
      </td>
      <td className="px-4 py-3">
        {task.assignees && task.assignees.length > 0 ? (
          <div className="flex -space-x-1">
            {task.assignees.map(a => (
              <Avatar key={a.id} name={a.full_name} src={a.avatar_url} size="xs" />
            ))}
          </div>
        ) : <span className="text-xs text-slate-400">—</span>}
      </td>
      <td className="px-4 py-3 text-xs tabular-nums text-slate-500 dark:text-slate-400">{formatDate(task.due_date)}</td>
    </tr>
  );
}

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const navigate = useNavigate();

  const [tab, setTab] = useState<'board' | 'list' | 'calendar' | 'timeline' | 'gantt' | 'milestones' | 'qa' | 'overview'>('board');
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [defaultStatus, setDefaultStatus] = useState<TaskStatus>('not_started');
  const [createDate, setCreateDate] = useState<string>('');
  
  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('all');
  const [taskAssigneeFilter, setTaskAssigneeFilter] = useState('all');
  const [taskDueDateFilter, setTaskDueDateFilter] = useState('all');

  const { data: project, isLoading: projLoading } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: async () => { const r = await projectApi.get(projectId); return r.data; },
    enabled: !!projectId,
  });

  const { data: rawTasks, isLoading: tasksLoading } = useQuery<Task[]>({
    queryKey: ['tasks', projectId],
    queryFn: async () => {
      const r = await taskApi.list(projectId);
      return Array.isArray(r.data) ? r.data : [];
    },
    enabled: !!projectId,
  });

  const tasks = Array.isArray(rawTasks) ? rawTasks : [];
  
  const uniqueAssignees = Array.from(new Map(
    tasks.flatMap(t => t.assignees || []).map(a => [a.id, a])
  ).values());

  const filteredTasks = tasks.filter(t => {
    const matchesSearch = t.title?.toLowerCase().includes(taskSearch.toLowerCase());
    const matchesStatus = taskStatusFilter === 'all' || t.status === taskStatusFilter;
    const matchesPriority = taskPriorityFilter === 'all' || t.priority === taskPriorityFilter;
    
    const matchesAssignee = taskAssigneeFilter === 'all' || 
      (taskAssigneeFilter === 'unassigned' ? (!t.assignees || t.assignees.length === 0) : 
       t.assignees?.some(a => a.id === Number(taskAssigneeFilter)));
       
    let matchesDueDate = true;
    if (taskDueDateFilter !== 'all') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      if (taskDueDateFilter === 'overdue') {
        if (!t.due_date || t.status === 'completed') matchesDueDate = false;
        else matchesDueDate = new Date(t.due_date) < today;
      } else if (taskDueDateFilter === 'today') {
        if (!t.due_date) matchesDueDate = false;
        else {
          const due = new Date(t.due_date);
          due.setHours(0, 0, 0, 0);
          matchesDueDate = due.getTime() === today.getTime();
        }
      } else if (taskDueDateFilter === 'upcoming') {
        if (!t.due_date || t.status === 'completed') matchesDueDate = false;
        else matchesDueDate = new Date(t.due_date) >= today;
      }
    }

    return matchesSearch && matchesStatus && matchesPriority && matchesAssignee && matchesDueDate;
  }).sort((a, b) => {
    // 1. Primary: Start date or Due date (newest date first)
    const dateA = a.start_date || a.due_date || (a.status === 'completed' && a.completed_at ? a.completed_at : a.created_at) || '';
    const dateB = b.start_date || b.due_date || (b.status === 'completed' && b.completed_at ? b.completed_at : b.created_at) || '';
    if (dateA && dateB && dateA !== dateB) {
      return dateB.localeCompare(dateA);
    }
    if (dateA && !dateB) return -1;
    if (!dateA && dateB) return 1;

    // 2. Secondary: Created At (newest first)
    const createdA = a.created_at || '';
    const createdB = b.created_at || '';
    if (createdA && createdB && createdA !== createdB) {
      return createdB.localeCompare(createdA);
    }

    // 3. Fallback: ID descending
    return (b.id || 0) - (a.id || 0);
  });



  if (projLoading) return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 animate-pulse">
      {/* Header Skeleton */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-8 pt-6 pb-4 flex-shrink-0">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-start gap-4">
            <Skeleton className="w-9 h-9 rounded-xl shrink-0 mt-0.5" />
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-20 rounded-lg" />
                <Skeleton className="h-5 w-16 rounded-lg" />
              </div>
              <Skeleton className="h-7 w-64 rounded-lg" />
              <Skeleton className="h-4 w-96 rounded" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-28 rounded-xl" />
            <Skeleton className="h-8 w-24 rounded-xl" />
          </div>
        </div>
        <Skeleton className="h-2 w-full rounded-full mb-4" />
        <div className="flex gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-20 rounded-lg" />
          ))}
        </div>
      </div>
      {/* Board Skeleton */}
      <div className="p-8 grid grid-cols-1 md:grid-cols-4 gap-4 flex-1">
        {Array.from({ length: 4 }).map((_, col) => (
          <div key={col} className="bg-slate-100/80 dark:bg-slate-900/60 rounded-2xl p-4 space-y-3">
            <Skeleton className="h-5 w-28 rounded-md" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
  if (!project) return <div className="p-8 text-slate-500">Project not found</div>;

  const progress = getProjectProgress(project.task_count, project.completed_task_count);
  const sc = PROJECT_STATUS_CONFIG[project.status];
  const pc = PRIORITY_CONFIG[project.priority];

  const handleAddTask = (status: TaskStatus, dateStr?: string) => {
    setDefaultStatus(status);
    if (dateStr) setCreateDate(dateStr);
    setCreateOpen(true);
  };

  return (
    <div className="flex flex-col" style={{ height: '100%' }}>
      {/* Project header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-8 pt-6 pb-0 flex-shrink-0">
        {/* Top row: back + title + actions */}
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-start gap-4">
            <button
              onClick={() => navigate(-1)}
              title="Go Back"
              className="group mt-0.5 flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs hover:shadow transition-all active:scale-95 flex-shrink-0"
            >
              <ArrowLeft size={16} className="group-hover:-translate-x-0.5 transition-transform" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <Badge className={sc.color}>{sc.label}</Badge>
                <Badge className={pc.color}>{pc.label}</Badge>
                <span className="text-xs text-slate-400 capitalize">{project.work_mode.replace('_', ' + ')}</span>
              </div>
              <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-slate-100 leading-tight truncate tracking-tight">{project.name}</h1>
              {project.description && <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">{project.description}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0 mt-0.5">

            <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)} className="px-2 rounded-xl">
              <Edit size={14} className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300" />
            </Button>
            <Button variant="primary" size="sm" onClick={() => handleAddTask('not_started')} className="rounded-xl">
              <Plus size={14} /> Add Task
            </Button>
          </div>
        </div>

        {/* Progress */}
        <div className="flex items-center gap-3 mb-4">
          <ProgressBar value={progress} className="flex-1" />
          <span className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300 w-10 text-right">{progress}%</span>
          <span className="text-xs tabular-nums text-slate-400">{project.completed_task_count}/{project.task_count} tasks</span>
          {project.target_date && <span className="text-xs tabular-nums text-slate-400">· Due {formatDate(project.target_date)}</span>}
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 pb-2 overflow-x-auto">
          {([
            { key: 'board', label: 'Board', icon: <Kanban size={14} /> },
            { key: 'list', label: 'List', icon: <List size={14} /> },
            { key: 'qa', label: 'Q/A', icon: <ShieldCheck size={14} /> },
            { key: 'calendar', label: 'Calendar', icon: <CalendarIcon size={14} /> },
            { key: 'gantt', label: 'Gantt', icon: <GanttChart size={14} /> },
            { key: 'milestones', label: 'Milestones', icon: <Diamond size={14} /> },
            { key: 'overview', label: 'Overview', icon: <CheckCircle2 size={14} /> },
          ] as const).map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer select-none transition-all duration-150 flex-shrink-0 active:scale-95 ${
                tab === t.key
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 font-bold border border-blue-200/60 dark:border-blue-800/60 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Content — fills remaining height */}
      <div className={`flex-1 min-h-0 flex flex-col ${tab === 'list' || tab === 'overview' || tab === 'qa' ? 'overflow-auto' : 'overflow-hidden'}`}>
        {tasksLoading ? (
          <div className="p-8 grid grid-cols-1 md:grid-cols-4 gap-4 flex-1 animate-pulse">
            {Array.from({ length: 4 }).map((_, col) => (
              <div key={col} className="bg-slate-100/70 dark:bg-slate-900/50 rounded-2xl p-4 space-y-3">
                <Skeleton className="h-5 w-28 rounded-md" />
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : tab === 'board' ? (
          <KanbanBoard tasks={tasks} onSelectTask={setSelectedTask} projectId={projectId} onAddTask={handleAddTask} />
        ) : tab === 'list' ? (
          <div className="px-8 py-6 flex flex-col h-full">
            {/* Task Filters */}
            <div className="flex flex-col sm:flex-row gap-3 mb-4 shrink-0 flex-wrap">
              <div className="flex items-center gap-2.5 bg-white dark:bg-[#0e1626] border border-slate-200/80 dark:border-slate-800/80 rounded-xl px-3.5 py-1.5 flex-1 min-w-[200px] max-w-sm shadow-2xs focus-within:ring-4 focus-within:ring-blue-500/10 focus-within:border-blue-500 transition-all">
                <Search size={15} className="text-slate-400" />
                <input
                  type="text"
                  placeholder="Search tasks..."
                  value={taskSearch}
                  onChange={e => setTaskSearch(e.target.value)}
                  className="text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 bg-transparent outline-none flex-1 py-1"
                />
              </div>
              
              <select
                value={taskStatusFilter}
                onChange={e => setTaskStatusFilter(e.target.value)}
                className="bg-white dark:bg-[#0e1626] border border-slate-200/80 dark:border-slate-800/80 rounded-xl px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all cursor-pointer"
              >
                <option value="all">All Statuses</option>
                {Object.entries(TASK_STATUS_CONFIG).map(([v, c]) => (
                  <option key={v} value={v}>{c.label}</option>
                ))}
              </select>

              <select
                value={taskPriorityFilter}
                onChange={e => setTaskPriorityFilter(e.target.value)}
                className="bg-white dark:bg-[#0e1626] border border-slate-200/80 dark:border-slate-800/80 rounded-xl px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all cursor-pointer"
              >
                <option value="all">All Priorities</option>
                {Object.entries(PRIORITY_CONFIG).map(([v, c]) => (
                  <option key={v} value={v}>{c.label}</option>
                ))}
              </select>

              <select
                value={taskAssigneeFilter}
                onChange={e => setTaskAssigneeFilter(e.target.value)}
                className="bg-white dark:bg-[#0e1626] border border-slate-200/80 dark:border-slate-800/80 rounded-xl px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all cursor-pointer"
              >
                <option value="all">All Assignees</option>
                <option value="unassigned">Unassigned</option>
                {uniqueAssignees.map(a => (
                  <option key={a.id} value={String(a.id)}>{a.full_name}</option>
                ))}
              </select>

              <select
                value={taskDueDateFilter}
                onChange={e => setTaskDueDateFilter(e.target.value)}
                className="bg-white dark:bg-[#0e1626] border border-slate-200/80 dark:border-slate-800/80 rounded-xl px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 outline-none shadow-2xs focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all cursor-pointer"
              >
                <option value="all">Any Due Date</option>
                <option value="overdue">Overdue</option>
                <option value="today">Due Today</option>
                <option value="upcoming">Upcoming</option>
              </select>
            </div>

            {filteredTasks.length === 0 ? (
              <EmptyState
                icon={<List size={22} />}
                title={tasks.length === 0 ? "No tasks yet" : "No matching tasks found"}
                description={tasks.length === 0 ? "Add your first task to this project." : "Try adjusting your filters to find what you're looking for."}
                action={<Button variant="primary" size="sm" onClick={() => handleAddTask('not_started')}><Plus size={14} />Add Task</Button>}
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex-1 min-h-0">
                <div className="overflow-auto h-full">
                  <table className="w-full">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">Task</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">Status</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">Priority</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">Assignee</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">Due Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTasks.map(t => <ListViewRow key={t.id} task={t} onSelect={() => setSelectedTask(t)} />)}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : tab === 'calendar' ? (
          <ProjectCalendarView projectId={projectId} onSelectTask={setSelectedTask} onAddTaskOnDate={(d) => handleAddTask('not_started', d)} />
        ) : tab === 'timeline' ? (
          <ProjectTimelineView projectId={projectId} onSelectTask={setSelectedTask} />
        ) : tab === 'gantt' ? (
          <ProjectGanttView projectId={projectId} onSelectTask={setSelectedTask} />
        ) : tab === 'milestones' ? (
          <ProjectMilestonesView projectId={projectId} />
        ) : tab === 'qa' ? (
          <div className="px-8 py-6"><ProjectQATab projectId={projectId} /></div>
        ) : (
          /* Overview tab */
          <div className="px-8 py-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 max-w-4xl">
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-slate-700 mb-4">Task Summary</h3>
                <div className="space-y-3">
                  {Object.entries(TASK_STATUS_CONFIG).map(([status, cfg]) => {
                    const count = tasks.filter(t => t.status === status).length;
                    return (
                      <div key={status} className="flex items-center gap-3">
                        <span className={`text-xs font-medium w-24 ${cfg.color}`}>{cfg.label}</span>
                        <div className="flex-1 bg-slate-100 rounded-full h-1.5">
                          <div
                            className="h-1.5 rounded-full bg-blue-500 transition-all"
                            style={{ width: tasks.length ? `${(count / tasks.length) * 100}%` : '0%' }}
                          />
                        </div>
                        <span className="text-xs text-slate-500 w-5 text-right">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-slate-700 mb-4">Project Info</h3>
                <div className="space-y-3 text-sm">
                  {[
                    { label: 'Work Mode', value: project.work_mode.replace('_', ' + ') },
                    { label: 'Start Date', value: formatDate(project.start_date) },
                    { label: 'Target Date', value: formatDate(project.target_date) },
                    { label: 'Total Tasks', value: String(project.task_count) },
                  ].map(row => (
                    <div key={row.label} className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-400">{row.label}</span>
                      <span className="font-medium text-slate-700 capitalize">{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Task detail drawer */}
      <TaskDetailDrawer task={selectedTask} onClose={() => setSelectedTask(null)} />

      {/* Create task modal */}
      <CreateTaskModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        projectId={projectId}
        defaultStatus={defaultStatus}
        defaultDate={createDate}
      />

      {/* Edit project modal */}
      <EditProjectModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        project={project}
      />
    </div>
  );
}

