import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Task, TaskActivity, TaskComment, TaskStatus } from '../../types';
import { taskApi, orgApi } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { Avatar, Button, Textarea, Modal } from '../../components/ui';
import { PRIORITY_CONFIG, TASK_STATUS_CONFIG, formatDate } from '../../utils';
import {
  X, ChevronRight, MessageSquare, Activity, Plus,
  CheckSquare, Square, Clock, Layers,
  Trash2, AlertCircle, RefreshCw, Check, Pencil
} from 'lucide-react';

function MultiSelectAssignee({ value, options, onChange, disabled }: { value: string[], options: {label: string, value: string}[], onChange: (v: string[]) => void, disabled?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOptions = options.filter(o => value.includes(o.value));
  
  return (
    <div className="relative w-full max-w-[220px]">
      <div 
        className={`min-h-[28px] p-1 border border-slate-200 rounded-lg bg-white flex flex-wrap gap-1 items-center focus-within:ring-1 focus-within:ring-blue-400 ${disabled ? 'opacity-70 cursor-not-allowed bg-slate-50' : 'cursor-pointer'}`}
        onClick={() => !disabled && setIsOpen(!isOpen)}
      >
        {selectedOptions.length === 0 ? <span className="text-xs text-slate-400 px-1 py-0.5">Unassigned</span> : null}
        {selectedOptions.map(opt => (
          <span key={opt.value} className="bg-blue-50 text-blue-700 border border-blue-100 text-[10px] px-1.5 py-0.5 rounded flex items-center gap-1 font-medium">
            {opt.label}
            {!disabled && (
              <X size={10} className="hover:text-blue-900 cursor-pointer" onClick={(e) => {
                e.stopPropagation();
                onChange(value.filter(v => v !== opt.value));
              }} />
            )}
          </span>
        ))}
      </div>
      {isOpen && !disabled && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute top-full left-0 mt-1 w-full bg-white border border-slate-200 shadow-lg rounded-lg max-h-48 overflow-y-auto z-50 py-1">
             {options.map(opt => {
               const isSelected = value.includes(opt.value);
               return (
                 <div 
                   key={opt.value} 
                   className={`px-3 py-1.5 text-xs cursor-pointer hover:bg-slate-50 flex items-center justify-between ${isSelected ? 'bg-blue-50/50 text-blue-700 font-medium' : 'text-slate-700'}`}
                   onClick={() => {
                     if (isSelected) onChange(value.filter(v => v !== opt.value));
                     else onChange([...value, opt.value]);
                   }}
                 >
                   {opt.label}
                   {isSelected && <Check size={12} className="text-blue-600" />}
                 </div>
               )
             })}
          </div>
        </>
      )}
    </div>
  )
}

interface TaskDetailDrawerProps {
  task: Task | null;
  onClose: () => void;
}

// ── Section wrapper ───────────────────────────────────────
function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="border-t border-slate-100 pt-5 pb-1">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
        {icon}{title}
      </p>
      {children}
    </div>
  );
}

// ── Inline property row ────────────────────────────────────
function PropRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-1.5 group">
      <span className="text-xs text-slate-400 w-24 flex-shrink-0">{label}</span>
      <div className="flex-1">{children}</div>
    </div>
  );
}

export default function TaskDetailDrawer({ task: initialTask, onClose }: TaskDetailDrawerProps) {
  const { orgId, user } = useAuthStore();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<'details' | 'activity'>('details');
  const [newComment, setNewComment] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);
  const [newSubtask, setNewSubtask] = useState('');
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [desc, setDesc] = useState(initialTask?.description ?? '');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const [isEditingReason, setIsEditingReason] = useState(false);
  const [reasonValue, setReasonValue] = useState('');

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const { data: reactiveTask } = useQuery({
    queryKey: ['task', initialTask?.id],
    queryFn: async () => (await taskApi.get(initialTask!.id)).data,
    initialData: initialTask,
    enabled: !!initialTask?.id,
  });

  const task = reactiveTask || initialTask;

  const toInputDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toISOString().split('T')[0];
  };

  useEffect(() => {
    if (task?.description !== undefined) {
      setDesc(task.description ?? '');
    }
  }, [task?.description]);

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['tasks'] });
    qc.invalidateQueries({ queryKey: ['unifiedMyTasks'] });
    qc.invalidateQueries({ queryKey: ['my-tasks'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['task', initialTask?.id] });
  };

  const { data: comments = [] } = useQuery<TaskComment[]>({
    queryKey: ['comments', task?.id],
    queryFn: async () => (await taskApi.comments(task!.id)).data,
    enabled: !!task?.id,
  });

  const { data: subtasks = [] } = useQuery<Task[]>({
    queryKey: ['subtasks', task?.id],
    queryFn: async () => (await taskApi.subtasks(task!.id)).data,
    enabled: !!task?.id,
  });

  const { data: activityLog = [] } = useQuery<TaskActivity[]>({
    queryKey: ['activity', task?.id],
    queryFn: async () => (await taskApi.activity(task!.id)).data,
    enabled: !!task?.id && activeTab === 'activity',
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees', orgId],
    queryFn: async () => (await orgApi.employees(orgId!)).data,
    enabled: !!orgId,
  });

  const [reopenTarget, setReopenTarget] = useState<string | null>(null);
  const [reopenReasonText, setReopenReasonText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const updateTask = useMutation({
    mutationFn: (data: any) => taskApi.update(task!.id, data),
    onSuccess: () => invalidateAll(),
    onError: (err: any) => {
      const detail = err.response?.data?.detail || err.response?.data?.message;
      const msg = typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map((d: any) => d.msg || JSON.stringify(d)).join(', ')
          : (detail ? JSON.stringify(detail) : 'Failed to update task.');
      setErrorMsg(msg);
    }
  });

  const handleStatusChange = (newStatus: string) => {
    if (task?.status === 'completed' && newStatus !== 'completed') {
      const canReopen = ['team_lead', 'manager', 'admin', 'super_admin'].includes(user?.role || '') || (task as any).project_manager_user_id === user?.id;
      if (!canReopen) {
        setErrorMsg("You cannot reopen this task. Please contact your TL to perform this action.");
        return;
      }
      setReopenTarget(newStatus);
    } else {
      updateTask.mutate({ status: newStatus });
    }
  };

  const handleConfirmReopen = () => {
    if (!reopenTarget || !reopenReasonText.trim()) return;
    updateTask.mutate({ status: reopenTarget, reopen_reason: reopenReasonText });
    setReopenTarget(null);
    setReopenReasonText("");
  };

  const deleteTask = useMutation({
    mutationFn: () => taskApi.delete(task!.id),
    onSuccess: () => { invalidateAll(); onClose(); },
  });

  const addComment = useMutation({
    mutationFn: () => taskApi.addComment(task!.id, newComment),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['comments', task?.id] });
      qc.invalidateQueries({ queryKey: ['activity', task?.id] });
      setNewComment('');
    },
  });

  const canManageComment = (c: TaskComment) => {
    if (!user) return false;
    const role = (user.role || '').toLowerCase();
    // 1. Author of the comment ("those who message")
    if (c.author_id === user.id) return true;
    // 2. Admin, Super Admin, Manager
    if (['admin', 'super_admin', 'manager'].includes(role)) return true;
    // 3. Team Lead
    if (['team_lead', 'tl'].includes(role)) return true;
    // 4. Assigned project manager or lead
    if ((task as any)?.project_manager_user_id === user.id || (task as any)?.project_lead_id === user.id) return true;
    return false;
  };

  const updateComment = useMutation({
    mutationFn: ({ commentId, content }: { commentId: number; content: string }) =>
      taskApi.updateComment(task!.id, commentId, content),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['comments', task?.id] });
      qc.invalidateQueries({ queryKey: ['activity', task?.id] });
      setEditingCommentId(null);
      setEditingCommentText('');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.detail || 'Failed to update comment');
    },
  });

  const deleteComment = useMutation({
    mutationFn: (commentId: number) => taskApi.deleteComment(task!.id, commentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['comments', task?.id] });
      qc.invalidateQueries({ queryKey: ['activity', task?.id] });
      setDeletingCommentId(null);
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.detail || 'Failed to delete comment');
    },
  });

  const createSubtask = useMutation({
    mutationFn: (title: string) =>
      taskApi.createSubtask(task!.id, { title, status: 'not_started', priority: 'medium' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subtasks', task?.id] });
      invalidateAll();
      setNewSubtask('');
      setAddingSubtask(false);
    },
  });

  const updateSubtask = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => taskApi.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['subtasks', task?.id] }),
  });

  if (!task) return null;

  const pc = (PRIORITY_CONFIG as Record<string, any>)[task.priority] || { label: 'Unknown', color: 'text-slate-600 bg-slate-100' };
  const sc = TASK_STATUS_CONFIG[task.status as TaskStatus] || { label: task.status || 'Unknown', color: 'text-slate-600', bg: 'bg-slate-100' };

  return (
    <div
      className="fixed inset-0 z-50 flex"
      onKeyDown={e => e.key === 'Escape' && onClose()}
      tabIndex={-1}
    >
      {/* Backdrop */}
      <div className="flex-1 bg-black/25 backdrop-blur-[2px]" onClick={onClose} />

      {/* Drawer */}
      <div className="w-[560px] bg-white shadow-2xl flex flex-col overflow-hidden border-l border-slate-200 animate-in slide-in-from-right duration-200">

        {/* ── Header ─────────────────────────────────────── */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-100 bg-slate-50/60 flex-shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Task</span>
            <ChevronRight size={12} />
            <span className="text-blue-600 font-semibold">#{task.project_task_number || task.id}</span>
            {task.project_name && (
              <>
                <ChevronRight size={12} />
                <span className="text-slate-600 font-medium truncate max-w-[140px]">{task.project_name}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              title="Delete task"
            >
              <Trash2 size={15} />
            </button>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* ── Delete confirmation ────────────────────────── */}
        {showDeleteConfirm && (
          <div className="flex-shrink-0 mx-6 mt-4 bg-red-50 border border-red-200 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <AlertCircle size={18} className="text-red-500 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-red-700">Delete this task?</p>
                <p className="text-xs text-red-500 mt-0.5">This action cannot be undone.</p>
                <div className="flex gap-2 mt-3">
                  <Button variant="danger" size="sm" loading={deleteTask.isPending} onClick={() => deleteTask.mutate()}>
                    Delete Task
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setShowDeleteConfirm(false)}>Cancel</Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Tabs ───────────────────────────────────────── */}
        <div className="flex border-b border-slate-100 px-6 flex-shrink-0">
          {([
            { key: 'details', label: 'Details' },
            { key: 'activity', label: 'Activity' },
          ] as const).map(t => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={[
                'px-1 py-3 text-xs font-semibold border-b-2 mr-5 transition-colors cursor-pointer',
                activeTab === t.key
                  ? 'border-blue-500 text-blue-700'
                  : 'border-transparent text-slate-400 hover:text-slate-700',
              ].join(' ')}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ── Scrollable content ─────────────────────────── */}
        <div className="flex-1 overflow-y-auto">
          <div className="px-6 py-5 space-y-1">

            {/* Title */}
            {isEditingTitle ? (
              <input
                autoFocus
                value={titleValue}
                onChange={e => setTitleValue(e.target.value)}
                onBlur={() => {
                  if (titleValue.trim() && titleValue !== task.title) updateTask.mutate({ title: titleValue });
                  setIsEditingTitle(false);
                }}
                onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                className="w-full text-xl font-bold text-slate-900 border-b-2 border-blue-400 outline-none bg-transparent pb-1 mb-4"
              />
            ) : (
              <h2
                className="text-xl font-bold text-slate-900 mb-4 cursor-text hover:text-blue-700 transition-colors leading-snug"
                onClick={() => { setTitleValue(task.title); setIsEditingTitle(true); }}
                title="Click to edit"
              >
                {task.title}
              </h2>
            )}

            {/* Status + Priority + ETA chips */}
            <div className="flex items-center gap-2 mb-5 flex-wrap">
              <select
                value={task.status}
                onChange={e => handleStatusChange(e.target.value)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border-0 cursor-pointer outline-none focus:ring-2 focus:ring-blue-300 ${sc.bg} ${sc.color}`}
              >
                {Object.entries(TASK_STATUS_CONFIG).map(([val, cfg]) => (
                  <option key={val} value={val}>{cfg.label}</option>
                ))}
              </select>

              <select
                value={task.priority}
                onChange={e => updateTask.mutate({ priority: e.target.value })}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border cursor-pointer outline-none focus:ring-2 focus:ring-blue-300 bg-white ${pc.color.split(' ')[0]}`}
              >
                {Object.entries(PRIORITY_CONFIG).map(([val, cfg]) => (
                  <option key={val} value={val}>{cfg.label}</option>
                ))}
              </select>

              {/* ETA Badge */}
              {task.eta_status && (
                <span className={`text-xs font-bold px-3 py-1.5 rounded-full border flex items-center gap-1.5 ${
                  task.eta_status === 'completed' ? 'bg-slate-100 border-slate-200 text-slate-600' :
                  task.eta_status === 'blocked' ? 'bg-purple-100 border-purple-200 text-purple-700' :
                  task.eta_status === 'delayed' ? 'bg-rose-100 border-rose-200 text-rose-700' :
                  task.eta_status === 'at_risk' ? 'bg-amber-100 border-amber-200 text-amber-700' :
                  'bg-emerald-100 border-emerald-200 text-emerald-700'
                }`}>
                  <Clock size={12} />
                  <span>ETA: {task.eta_status.replace('_', ' ').toUpperCase()} ({task.eta_date || task.due_date || 'N/A'})</span>
                </span>
              )}

              {task.is_overdue && (
                <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-red-100 text-red-600 flex items-center gap-1">
                  <Clock size={11} /> Overdue
                </span>
              )}
            </div>

            {activeTab === 'details' && (
              <>
                {/* ── Rework Info ────────────────────────── */}
                {task.rework_count ? (
                  <div className="mb-4 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm mb-1">
                      <RefreshCw size={14} />
                      <span>Rework Tracking (Count: {task.rework_count})</span>
                      {task.is_reopened && (
                        <span className="text-[10px] font-bold bg-amber-600 text-white px-1.5 py-0.5 rounded-full ml-1">ACTIVE</span>
                      )}
                    </div>
                    {task.is_reopened && (
                      <div className="mt-2">
                        <span className="font-semibold block mb-0.5 text-amber-900 text-xs">TL Comment / Reason:</span>
                        {isEditingReason ? (
                          <Textarea
                            autoFocus
                            value={reasonValue}
                            onChange={e => setReasonValue(e.target.value)}
                            onBlur={() => {
                              if (reasonValue.trim() && reasonValue !== task.reopen_reason) {
                                updateTask.mutate({ reopen_reason: reasonValue });
                              }
                              setIsEditingReason(false);
                            }}
                            className="text-xs bg-white border-amber-300 focus:ring-amber-400 mt-1"
                            rows={2}
                          />
                        ) : (
                          <p 
                            className={`text-xs text-amber-800 bg-amber-100/50 p-2 rounded border border-amber-100 ${
                              ['team_lead', 'manager', 'admin', 'super_admin'].includes(user?.role || '') || task.project_manager_user_id === user?.id
                                ? 'cursor-pointer hover:bg-amber-100/80 hover:border-amber-300 transition-colors' 
                                : ''
                            }`}
                            onClick={() => {
                              if (['team_lead', 'manager', 'admin', 'super_admin'].includes(user?.role || '') || task.project_manager_user_id === user?.id) {
                                setReasonValue(task.reopen_reason || '');
                                setIsEditingReason(true);
                              }
                            }}
                            title={['team_lead', 'manager', 'admin', 'super_admin'].includes(user?.role || '') || task.project_manager_user_id === user?.id ? "Click to edit reason" : undefined}
                          >
                            {task.reopen_reason || <span className="italic opacity-70">No reason provided</span>}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ) : null}

                {/* ── Properties ─────────────────────────── */}
                <div className="bg-slate-50/60 rounded-xl px-4 py-1 mb-2">
                  <PropRow label="Assignees">
                    <MultiSelectAssignee
                      value={task.id < 0 && task.assignee_name ? ['sp_assignee'] : (task.assignees?.map((a: any) => String(a.id)) || [])}
                      options={[
                        ...(task.id < 0 && task.assignee_name ? [{ label: `${task.assignee_name} (Auto-synced)`, value: 'sp_assignee' }] : []),
                        ...employees.map((emp: any) => ({ label: emp.full_name, value: String(emp.id) }))
                      ]}
                      onChange={(vals: string[]) => {
                        const ids = vals.filter(v => v !== 'sp_assignee').map(Number);
                        updateTask.mutate({ assignee_ids: ids });
                      }}
                      disabled={task.id < 0}
                    />
                  </PropRow>

                  <PropRow label="Due date">
                    <input
                      type="date"
                      value={toInputDate(task.due_date)}
                      onChange={e => updateTask.mutate({ due_date: e.target.value || null })}
                      className="text-xs text-slate-700 px-2 py-1 rounded-lg border border-slate-200 bg-white cursor-pointer outline-none focus:ring-1 focus:ring-blue-400"
                    />
                  </PropRow>

                  <PropRow label="Start date">
                    <input
                      type="date"
                      value={toInputDate(task.start_date)}
                      onChange={e => updateTask.mutate({ start_date: e.target.value || null })}
                      className="text-xs text-slate-700 px-2 py-1 rounded-lg border border-slate-200 bg-white cursor-pointer outline-none focus:ring-1 focus:ring-blue-400"
                    />
                  </PropRow>

                  <PropRow label="Estimate">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="0 hrs"
                      defaultValue={task.estimated_hours ?? ''}
                      onBlur={e => updateTask.mutate({ estimated_hours: e.target.value ? Number(e.target.value) : null })}
                      className="text-xs text-slate-700 px-2 py-1 rounded-lg border border-slate-200 bg-white outline-none focus:ring-1 focus:ring-blue-400 w-24"
                    />
                    <span className="text-xs text-slate-400 ml-1.5">hours</span>
                  </PropRow>

                  {task.completed_at && (
                    <PropRow label="Completed">
                      <span className="text-xs text-green-600 font-medium">{formatDate(task.completed_at)}</span>
                    </PropRow>
                  )}
                </div>

                {/* ── Description ────────────────────────── */}
                <Section title="Description" icon={<Layers size={12} />}>
                  <Textarea
                    placeholder="Add a description..."
                    rows={5}
                    value={desc}
                    onChange={e => setDesc(e.target.value)}
                    onBlur={() => {
                      if (desc !== task.description) updateTask.mutate({ description: desc });
                    }}
                  />
                </Section>


                {/* ── Subtasks ────────────────────────────── */}
                <Section title={`Subtasks${task.subtask_count ? ` · ${task.completed_subtask_count}/${task.subtask_count}` : ''}`} icon={<CheckSquare size={12} />}>
                  <div className="space-y-1 mb-3">
                    {subtasks.map((sub: Task) => {
                      const ssc = TASK_STATUS_CONFIG[sub.status as TaskStatus] || { label: sub.status || 'Unknown', color: 'text-slate-600', bg: 'bg-slate-100' };
                      return (
                        <div key={sub.id} className="flex items-center gap-2 group py-1 px-2 rounded-lg hover:bg-slate-50 transition-colors">
                          <button
                            onClick={() => updateSubtask.mutate({
                              id: sub.id,
                              data: { status: sub.status === 'completed' ? 'not_started' : 'completed' }
                            })}
                            className="text-slate-400 hover:text-blue-600 flex-shrink-0 transition-colors"
                          >
                            {sub.status === 'completed'
                              ? <CheckSquare size={15} className="text-green-500" />
                              : <Square size={15} />}
                          </button>
                          <span className={`text-sm flex-1 ${sub.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                            {sub.title}
                          </span>
                          <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${ssc.bg} ${ssc.color} opacity-0 group-hover:opacity-100 transition-opacity`}>
                            {ssc.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {addingSubtask ? (
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        type="text"
                        placeholder="Subtask title..."
                        value={newSubtask}
                        onChange={e => setNewSubtask(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && newSubtask.trim()) createSubtask.mutate(newSubtask.trim());
                          if (e.key === 'Escape') { setAddingSubtask(false); setNewSubtask(''); }
                        }}
                        className="flex-1 text-sm px-3 py-1.5 border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300"
                      />
                      <Button variant="primary" size="sm" loading={createSubtask.isPending}
                        onClick={() => newSubtask.trim() && createSubtask.mutate(newSubtask.trim())}>
                        Add
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => { setAddingSubtask(false); setNewSubtask(''); }}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setAddingSubtask(true)}
                      className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-blue-600 hover:bg-blue-50 px-2 py-1.5 rounded-lg transition-colors w-full"
                    >
                      <Plus size={13} /> Add subtask
                    </button>
                  )}
                </Section>

                {/* ── Comments ────────────────────────────── */}
                <Section title={`Comments${comments.length ? ` (${comments.length})` : ''}`} icon={<MessageSquare size={12} />}>
                  <div className="space-y-3 mb-4">
                    {comments.map((c: TaskComment) => {
                      const isEditing = editingCommentId === c.id;
                      const isConfirmingDelete = deletingCommentId === c.id;
                      const canManage = canManageComment(c);
                      const isEdited = c.updated_at && c.updated_at !== c.created_at;

                      return (
                        <div key={c.id} className="group flex gap-3">
                          <Avatar name={c.author_name ?? ''} size="xs" className="flex-shrink-0 mt-0.5" />
                          <div className="flex-1 bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100 transition-colors hover:border-slate-200">
                            {/* Comment Header */}
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-semibold text-slate-700">{c.author_name || 'Anonymous'}</p>
                                {c.author_id === user?.id && (
                                  <span className="text-[9px] font-medium bg-blue-50 text-blue-600 px-1.5 py-0.2 rounded-full border border-blue-100">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                {isEdited && (
                                  <span className="text-[9px] text-slate-400 italic">
                                    (edited)
                                  </span>
                                )}
                                <span className="text-[10px] text-slate-400">{formatDate(c.created_at)}</span>

                                {/* Edit & Delete action buttons when authorized */}
                                {canManage && !isEditing && !isConfirmingDelete && (
                                  <div className="flex items-center gap-1 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity ml-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCommentId(c.id);
                                        setEditingCommentText(c.content);
                                        setDeletingCommentId(null);
                                      }}
                                      className="p-1 text-slate-400 hover:text-blue-600 hover:bg-white rounded-md transition-colors cursor-pointer"
                                      title="Edit comment"
                                    >
                                      <Pencil size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDeletingCommentId(c.id);
                                        setEditingCommentId(null);
                                      }}
                                      className="p-1 text-slate-400 hover:text-red-600 hover:bg-white rounded-md transition-colors cursor-pointer"
                                      title="Delete comment"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Comment Body / Edit View */}
                            {isEditing ? (
                              <div className="space-y-2 pt-1">
                                <textarea
                                  value={editingCommentText}
                                  onChange={e => setEditingCommentText(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                                      e.preventDefault();
                                      if (editingCommentText.trim()) {
                                        updateComment.mutate({ commentId: c.id, content: editingCommentText.trim() });
                                      }
                                    } else if (e.key === 'Escape') {
                                      setEditingCommentId(null);
                                    }
                                  }}
                                  rows={2}
                                  className="w-full text-sm px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 text-slate-800 resize-none"
                                  autoFocus
                                />
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] text-slate-400">Press Ctrl+Enter to save, Esc to cancel</span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setEditingCommentId(null)}
                                      className="px-2 py-1 text-xs text-slate-600 hover:text-slate-800 hover:bg-slate-200/50 rounded-md transition-colors cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <Button
                                      variant="primary"
                                      size="sm"
                                      onClick={() => {
                                        if (editingCommentText.trim()) {
                                          updateComment.mutate({ commentId: c.id, content: editingCommentText.trim() });
                                        }
                                      }}
                                      disabled={!editingCommentText.trim() || updateComment.isPending}
                                      loading={updateComment.isPending}
                                    >
                                      Save
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            ) : isConfirmingDelete ? (
                              <div className="p-2 bg-red-50/80 border border-red-200/80 rounded-lg mt-1 space-y-2 animate-in fade-in duration-150">
                                <p className="text-xs font-medium text-red-800">
                                  Are you sure you want to delete this comment?
                                </p>
                                <div className="flex items-center gap-2 justify-end">
                                  <button
                                    type="button"
                                    onClick={() => setDeletingCommentId(null)}
                                    className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-800 bg-white border border-slate-200 rounded-md shadow-xs cursor-pointer font-medium"
                                  >
                                    Cancel
                                  </button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={() => deleteComment.mutate(c.id)}
                                    loading={deleteComment.isPending}
                                  >
                                    Delete
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{c.content}</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Write a comment..."
                      value={newComment}
                      onChange={e => setNewComment(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && newComment.trim() && addComment.mutate()}
                      className="flex-1 text-sm px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-300 placeholder:text-slate-400"
                    />
                    <Button variant="primary" size="sm" onClick={() => addComment.mutate()}
                      disabled={!newComment.trim()} loading={addComment.isPending}>
                      Send
                    </Button>
                  </div>
                </Section>
              </>
            )}

            {/* ── Activity tab ─────────────────────────── */}
            {activeTab === 'activity' && (
              <div className="pt-2">
                {activityLog.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-8">No activity yet.</p>
                ) : (
                  <div className="space-y-3">
                    {activityLog.map((entry: TaskActivity) => (
                      <div key={entry.id} className="flex gap-3">
                        <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <Activity size={12} className="text-blue-500" />
                        </div>
                        <div className="flex-1 pt-0.5">
                          <p className="text-sm text-slate-700 leading-snug">
                            <span className="font-semibold">{entry.actor_name ?? 'Someone'}</span>{' '}
                            {entry.description}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">{formatDate(entry.created_at)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reopen Task Dialog */}
      <Modal 
        open={!!reopenTarget} 
        onClose={() => { setReopenTarget(null); setReopenReasonText(""); }}
        title="Reopen Task"
      >
        <div className="p-6">
          <p className="text-sm text-slate-600 mb-4">
            This task has already been marked as completed. Please provide a reason for reopening it.
          </p>
          <Textarea 
            label="Reason"
            placeholder="e.g. Needs rework on..."
            value={reopenReasonText}
            onChange={(e) => setReopenReasonText(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-3 mt-6">
            <Button variant="ghost" onClick={() => { setReopenTarget(null); setReopenReasonText(""); }}>
              Cancel
            </Button>
            <Button 
              variant="primary" 
              onClick={handleConfirmReopen}
              disabled={!reopenReasonText.trim()}
              loading={updateTask.isPending}
            >
              Reopen Task
            </Button>
          </div>
        </div>
      </Modal>

      {/* Error Message Dialog */}
      <Modal 
        open={!!errorMsg} 
        onClose={() => setErrorMsg(null)}
        title="Action Denied"
      >
        <div className="p-6">
          <p className="text-sm text-slate-700 mb-6">{errorMsg}</p>
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setErrorMsg(null)}>
              OK
            </Button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
