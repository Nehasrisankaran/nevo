import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { peopleApi, projectApi } from '../../services/api';
import type { Employee, Priority, TaskStatus } from '../../types';
import { Avatar, Spinner, Button, Modal, Input, Textarea, Select } from '../../components/ui';
import { cn, PRIORITY_CONFIG, TASK_STATUS_CONFIG } from '../../utils';
import { useAuthStore } from '../../stores/authStore';
import { toast } from '../../stores/notificationStore';
import {
  ArrowLeft, Mail, MessageSquare, MoreHorizontal,
  Shield, AlertTriangle, UserX, RefreshCw, ChevronDown,
  Building2, Edit, MapPin, Plus
} from 'lucide-react';

import OverviewTab   from './tabs/OverviewTab';
import WorkTab       from './tabs/WorkTab';
import ProjectsTab   from './tabs/ProjectsTab';
import TeamsTab      from './tabs/TeamsTab';
import ActivityTab   from './tabs/ActivityTab';
import EditEmployeeModal from './EditEmployeeModal';

// ── Status badge ───────────────────────────────────────────
const STATUS_CFG: Record<string, { dot: string; badge: string; label: string }> = {
  active:     { dot: 'bg-emerald-500', badge: 'text-emerald-700 bg-emerald-50 border border-emerald-200', label: 'Active' },
  on_leave:   { dot: 'bg-amber-500',   badge: 'text-amber-700 bg-amber-50 border border-amber-200',       label: 'On Leave' },
  terminated: { dot: 'bg-red-500',     badge: 'text-red-700 bg-red-50 border border-red-200',             label: 'Deactivated' },
  invited:    { dot: 'bg-blue-500',    badge: 'text-blue-700 bg-blue-50 border border-blue-200',           label: 'Invited' },
};

const TABS = [
  { id: 'overview',  label: 'Overview'  },
  { id: 'work',      label: 'Work'      },
  { id: 'projects',  label: 'Projects'  },
  { id: 'teams',     label: 'Teams'     },
  { id: 'activity',  label: 'Activity'  },
];

// ── Confirm modal ──────────────────────────────────────────
function ConfirmModal({
  open, onClose, title, description, confirmLabel, confirmVariant, onConfirm, loading,
}: {
  open: boolean; onClose: () => void; title: string; description: string;
  confirmLabel: string; confirmVariant?: 'primary' | 'danger'; onConfirm: () => void; loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <div className="p-6">
        <p className="text-sm text-slate-600 mb-6">{description}</p>
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant={confirmVariant ?? 'danger'} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </Modal>
  );
}

// ── Main Page ──────────────────────────────────────────────
export default function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const empId = Number(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState('overview');
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'suspend' | 'activate' | 'deactivate' | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);

  const isManager = ['admin', 'super_admin', 'manager'].includes(user?.role || '');
  const isAdmin   = ['admin', 'super_admin'].includes(user?.role || '');
  const userRole  = (user?.role || '').toLowerCase();
  const canAssign = ['admin', 'super_admin', 'manager', 'hr', 'pmo', 'team_lead'].includes(userRole) || user?.employee_id === empId;

  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const todayStr = new Date().toISOString().split('T')[0];
  const [assignForm, setAssignForm] = useState({
    title: '',
    description: '',
    project_id: '',
    priority: 'medium' as Priority,
    status: 'not_started' as TaskStatus,
    start_date: todayStr,
    due_date: todayStr,
    estimated_hours: '',
  });

  const { data: emp, isLoading, isError } = useQuery<Employee>({
    queryKey: ['employee', empId],
    queryFn: async () => { const r = await peopleApi.get(empId); return r.data; },
    enabled: !!empId,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['org-projects', emp?.organization_id],
    queryFn: async () => {
      if (!emp?.organization_id) return [];
      const res = await projectApi.list(emp.organization_id);
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: !!emp?.organization_id && isAssignModalOpen,
  });

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!assignForm.title.trim()) throw new Error('Task title is required');
      const payload: any = {
        title: assignForm.title.trim(),
        description: assignForm.description.trim() || undefined,
        priority: assignForm.priority,
        status: assignForm.status,
        start_date: assignForm.start_date || undefined,
        due_date: assignForm.due_date || undefined,
        estimated_hours: assignForm.estimated_hours ? parseFloat(assignForm.estimated_hours) : undefined,
      };
      if (assignForm.project_id) {
        payload.project_id = Number(assignForm.project_id);
      }
      return peopleApi.assignTask(empId, payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['emp-tasks', empId] });
      qc.invalidateQueries({ queryKey: ['employee', empId] });
      qc.invalidateQueries({ queryKey: ['unifiedMyTasks'] });
      toast.success('Task assigned successfully');
      setIsAssignModalOpen(false);
      setAssignForm({
        title: '',
        description: '',
        project_id: '',
        priority: 'medium',
        status: 'not_started',
        start_date: todayStr,
        due_date: todayStr,
        estimated_hours: '',
      });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.detail || err?.message || 'Failed to assign task');
    },
  });

  const { data: directReports = [] } = useQuery<Employee[]>({
    queryKey: ['emp-reports', empId],
    queryFn: async () => { const r = await peopleApi.directReports(empId); return Array.isArray(r.data) ? r.data : []; },
    enabled: !!empId,
  });

  const { data: activity = [] } = useQuery<any[]>({
    queryKey: ['emp-activity-ov', empId],
    queryFn: async () => { const r = await peopleApi.activity(empId, 10); return Array.isArray(r.data) ? r.data : []; },
    enabled: !!empId,
  });

  const statusMutation = useMutation({
    mutationFn: async (action: 'suspend' | 'activate' | 'deactivate') => {
      if (action === 'suspend') await peopleApi.suspend(empId);
      else if (action === 'activate') await peopleApi.activate(empId);
      else await peopleApi.deactivate(empId);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee', empId] });
      qc.invalidateQueries({ queryKey: ['employees'] });
      setConfirmAction(null);
    },
  });

  const editMutation = useMutation({
    mutationFn: async (data: any) => await peopleApi.update(empId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee', empId] });
      qc.invalidateQueries({ queryKey: ['employees'] });
      setEditModalOpen(false);
    }
  });

  const [branchValue, setBranchValue] = useState(emp?.branch || '');
  useEffect(() => {
    if (emp?.branch) setBranchValue(emp.branch);
  }, [emp?.branch]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <Spinner className="w-10 h-10 mx-auto mb-4" />
          <p className="text-sm text-slate-500">Loading profile…</p>
        </div>
      </div>
    );
  }

  if (isError || !emp) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <AlertTriangle size={32} className="text-red-400" />
        <p className="text-slate-700 font-semibold">Employee could not be loaded.</p>
        <Button variant="secondary" onClick={() => navigate('/people')}>Back to People</Button>
      </div>
    );
  }

  const st = STATUS_CFG[emp.status] || STATUS_CFG['active'];

  const CONFIRM_CFG = {
    suspend: {
      title: `Suspend ${emp.full_name}?`,
      description: 'They will no longer be able to sign in. You can reactivate them at any time.',
      confirmLabel: 'Suspend',
      confirmVariant: 'danger' as const,
    },
    activate: {
      title: `Reactivate ${emp.full_name}?`,
      description: 'This will restore their access to the organization.',
      confirmLabel: 'Reactivate',
      confirmVariant: 'primary' as const,
    },
    deactivate: {
      title: `Deactivate ${emp.full_name}?`,
      description: 'This will permanently deactivate their account. Historical data will be preserved. This action should be used when an employee leaves the organization.',
      confirmLabel: 'Deactivate',
      confirmVariant: 'danger' as const,
    },
  };

  return (
    <div className="w-full min-h-full">
      {/* ── Profile Header ─────────────────────────────── */}
      <div className="bg-white border-b border-slate-200 px-8 pt-6 pb-0">
        {/* Back + actions row */}
        <div className="flex items-center justify-between mb-5">
          <button
            onClick={() => navigate('/people')}
            className="group flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800 transition-colors"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-0.5 transition-transform" />
            People
          </button>

          <div className="flex items-center gap-2">
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => {
                if (emp.email) {
                  window.open(`https://outlook.office.com/mail/deeplink/compose?to=${emp.email}`, '_blank');
                }
              }}
            >
              <Mail size={14} /> Email
            </Button>
            <div className="relative">
              <Button 
                variant="secondary" 
                size="sm"
                onClick={() => setMessageOpen(o => !o)}
              >
                <MessageSquare size={14} /> Message <ChevronDown size={12} />
              </Button>
              {messageOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMessageOpen(false)} />
                  <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1 overflow-hidden">
                    <button
                      className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                      onClick={() => { 
                        setMessageOpen(false); 
                        if (emp.email) {
                          window.open(`https://teams.microsoft.com/l/chat/0/0?users=${emp.email}`, '_blank');
                        }
                      }}
                    >
                      Teams (Web)
                    </button>
                    <button
                      className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                      onClick={() => { 
                        setMessageOpen(false); 
                        if (emp.email) {
                          window.location.href = `msteams://teams.microsoft.com/l/chat/0/0?users=${emp.email}`;
                        }
                      }}
                    >
                      Teams (Desktop App)
                    </button>
                  </div>
                </>
              )}
            </div>

            {canAssign && (
              <Button
                variant="primary"
                size="sm"
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs"
                onClick={() => setIsAssignModalOpen(true)}
              >
                <Plus size={14} /> Assign Task
              </Button>
            )}

            {isManager && (
              <div className="relative">
                <Button
                  variant="secondary" size="sm"
                  onClick={() => setMoreOpen(o => !o)}
                  id="emp-more-btn"
                >
                  <MoreHorizontal size={14} /> More <ChevronDown size={12} />
                </Button>
                {moreOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setMoreOpen(false)} />
                    <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1 overflow-hidden">
                      {isManager && (
                        <button
                          className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                          onClick={() => { setMoreOpen(false); setEditModalOpen(true); }}
                        >
                          <Edit size={14} /> Edit Employee
                        </button>
                      )}
                      {emp.status !== 'active' && (
                        <button
                          className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-emerald-700 hover:bg-emerald-50 transition-colors"
                          onClick={() => { setMoreOpen(false); setConfirmAction('activate'); }}
                        >
                          <RefreshCw size={14} /> Reactivate
                        </button>
                      )}
                      {emp.status === 'active' && isManager && (
                        <button
                          className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-amber-700 hover:bg-amber-50 transition-colors"
                          onClick={() => { setMoreOpen(false); setConfirmAction('suspend'); }}
                        >
                          <Shield size={14} /> Suspend
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-red-700 hover:bg-red-50 transition-colors"
                          onClick={() => { setMoreOpen(false); setConfirmAction('deactivate'); }}
                        >
                          <UserX size={14} /> Deactivate
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Profile identity */}
        <div className="flex items-end gap-5 mb-6">
          <div className="relative">
            <Avatar name={emp.full_name} src={emp.avatar_url} size="lg"
              className="!w-20 !h-20 text-2xl ring-4 ring-white shadow-md" />
            <span className={cn('absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white', st.dot)} />
          </div>

          <div className="flex-1 pb-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-slate-900">{emp.full_name}</h1>
              <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium', st.badge)}>
                <span className={cn('w-1.5 h-1.5 rounded-full', st.dot)} />{st.label}
              </span>
            </div>
            <p className="text-slate-500 mt-0.5">{emp.designation || 'No designation'}</p>
            <div className="flex items-center gap-2 mt-1 text-sm text-slate-400 flex-wrap">
              <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700">
                <Building2 size={12} className="text-slate-500" />
                <span>{emp.department_name || 'Not Assigned'}</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700">
                <MapPin size={12} className="text-slate-500" />
                <input 
                  type="text" 
                  value={branchValue} 
                  onChange={(e) => setBranchValue(e.target.value)}
                  onBlur={() => {
                    if (branchValue !== (emp.branch || '')) {
                      editMutation.mutate({ branch: branchValue });
                    }
                  }}
                  className="bg-transparent border-none p-0 w-24 outline-none focus:ring-0 text-xs font-semibold text-slate-700 placeholder:text-slate-400"
                  placeholder="Set Branch"
                />
              </div>
              {emp.teams && emp.teams.length > 0 && (
                <>
                  <span className="text-slate-300">·</span>
                  {emp.teams.slice(0, 2).map(t => (
                    <span key={t.id}>{t.name}</span>
                  ))}
                </>
              )}
              {emp.manager_name && (
                <>
                  <span className="text-slate-300">·</span>
                  <span>Reports to <button
                    onClick={() => emp.manager_id && navigate(`/people/${emp.manager_id}`)}
                    className="text-blue-600 hover:underline"
                  >{emp.manager_name}</button></span>
                </>
              )}
            </div>
          </div>

          {/* Quick stats */}
          <div className="flex items-center gap-4 pb-2 flex-shrink-0">
            {[
              { label: 'Projects', value: emp.active_projects_count ?? 0 },
              { label: 'Tasks', value: emp.active_tasks_count ?? 0 },
              { label: 'Workload', value: `${emp.workload_percentage ?? 0}%` },
            ].map(s => (
              <div key={s.label} className="text-center">
                <p className="text-xl font-bold text-slate-800">{s.value}</p>
                <p className="text-xs text-slate-400">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-0 -mb-px">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-5 py-3 text-sm font-medium border-b-2 transition-all',
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab content ─────────────────────────────────── */}
      <div className="px-8 py-6">
        {activeTab === 'overview' && (
          <OverviewTab emp={emp} directReports={directReports} activity={activity} />
        )}
        {activeTab === 'work' && <WorkTab empId={empId} />}
        {activeTab === 'projects' && <ProjectsTab empId={empId} />}
        {activeTab === 'teams' && <TeamsTab empId={empId} />}
        {activeTab === 'activity' && <ActivityTab empId={empId} />}
      </div>

      {/* ── Confirm modals ────────────────────────────── */}
      {confirmAction && (
        <ConfirmModal
          open={true}
          onClose={() => setConfirmAction(null)}
          title={CONFIRM_CFG[confirmAction].title}
          description={CONFIRM_CFG[confirmAction].description}
          confirmLabel={CONFIRM_CFG[confirmAction].confirmLabel}
          confirmVariant={CONFIRM_CFG[confirmAction].confirmVariant}
          onConfirm={() => statusMutation.mutate(confirmAction)}
          loading={statusMutation.isPending}
        />
      )}

      {editModalOpen && (
        <EditEmployeeModal
          open={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          employee={emp}
          onSubmit={async (data) => { await editMutation.mutateAsync(data); }}
          isSubmitting={editMutation.isPending}
        />
      )}

      {/* ── Assign Task Modal ──────────────────────────── */}
      {isAssignModalOpen && (
        <Modal
          open={isAssignModalOpen}
          onClose={() => setIsAssignModalOpen(false)}
          title={`Assign Task to ${emp?.full_name || 'Employee'}`}
          size="lg"
        >
          <div className="px-6 py-5 space-y-4">
            <Input
              id="profile-assign-task-title"
              label="Task Title *"
              placeholder="e.g. Conduct interview / Submit GST returns"
              value={assignForm.title}
              onChange={e => setAssignForm(f => ({ ...f, title: e.target.value }))}
              autoFocus
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Project (Optional)</label>
                <Select
                  id="profile-assign-task-project"
                  value={assignForm.project_id}
                  onChange={e => setAssignForm(f => ({ ...f, project_id: e.target.value }))}
                >
                  <option value="">No Project (General / Internal)</option>
                  {projects.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
                <p className="text-[11px] text-slate-400">Leave unselected for individual/operational tasks.</p>
              </div>

              <div>
                <Input
                  id="profile-assign-task-hours"
                  label="Estimated Hours"
                  type="number"
                  placeholder="e.g. 4"
                  value={assignForm.estimated_hours}
                  onChange={e => setAssignForm(f => ({ ...f, estimated_hours: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Select
                id="profile-assign-task-status"
                label="Status"
                value={assignForm.status}
                onChange={e => setAssignForm(f => ({ ...f, status: e.target.value as TaskStatus }))}
              >
                {Object.entries(TASK_STATUS_CONFIG).map(([val, cfg]) => (
                  <option key={val} value={val}>
                    {cfg.label}
                  </option>
                ))}
              </Select>

              <Select
                id="profile-assign-task-priority"
                label="Priority"
                value={assignForm.priority}
                onChange={e => setAssignForm(f => ({ ...f, priority: e.target.value as Priority }))}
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
                id="profile-assign-task-start"
                label="Start Date"
                type="date"
                value={assignForm.start_date}
                onChange={e => setAssignForm(f => ({ ...f, start_date: e.target.value }))}
              />
              <Input
                id="profile-assign-task-due"
                label="Due Date"
                type="date"
                value={assignForm.due_date}
                onChange={e => setAssignForm(f => ({ ...f, due_date: e.target.value }))}
              />
            </div>

            <Textarea
              id="profile-assign-task-desc"
              label="Description"
              placeholder="Instructions, deliverables, or checklist for the employee..."
              rows={3}
              value={assignForm.description}
              onChange={e => setAssignForm(f => ({ ...f, description: e.target.value }))}
            />

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <Button variant="ghost" onClick={() => setIsAssignModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={assignMutation.isPending}
                onClick={() => assignMutation.mutate()}
                disabled={!assignForm.title.trim()}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                Assign Task
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
