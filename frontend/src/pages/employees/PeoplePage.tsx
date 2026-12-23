import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import {
  Avatar, EmptyState, Button, Skeleton, Modal,
} from '../../components/ui';

import type { Employee, Department } from '../../types';
import {
  Users, UserPlus, Search, LayoutGrid, LayoutList,
  MapPin, CheckCircle2, Clock, AlertTriangle,
  Building2, UsersRound, Copy,
} from 'lucide-react';
import { cn } from '../../utils';
import { orgApi, BASE_URL } from '../../services/api';
import { toast } from '../../stores/notificationStore';

// ── Status helpers ─────────────────────────────────────────
const STATUS_CONFIG: Record<string, { dot: string; badge: string; label: string }> = {
  active: { dot: 'bg-emerald-500', badge: 'text-emerald-700 bg-emerald-50 border border-emerald-200', label: 'Active' },
  on_leave: { dot: 'bg-amber-500', badge: 'text-amber-700 bg-amber-50 border border-amber-200', label: 'On Leave' },
  terminated: { dot: 'bg-red-500', badge: 'text-red-700 bg-red-50 border border-red-200', label: 'Deactivated' },
  invited: { dot: 'bg-blue-500', badge: 'text-blue-700 bg-blue-50 border border-blue-200', label: 'Invited' },
  suspended: { dot: 'bg-slate-500', badge: 'text-slate-700 bg-slate-100 border border-slate-200', label: 'Suspended' },
};

const WORKLOAD_CONFIG: Record<string, { color: string; bg: string; label: string }> = {
  Underutilized: { color: 'text-slate-500', bg: 'bg-slate-200', label: 'Underutilized' },
  Healthy: { color: 'text-emerald-600', bg: 'bg-emerald-500', label: 'Healthy' },
  High: { color: 'text-amber-600', bg: 'bg-amber-500', label: 'High' },
  Overloaded: { color: 'text-red-600', bg: 'bg-red-500', label: 'Overloaded' },
};

// ── WorkloadBar ────────────────────────────────────────────
function WorkloadBar({ pct, status }: { pct: number; status: string }) {
  const cfg = WORKLOAD_CONFIG[status] || WORKLOAD_CONFIG['Healthy'];
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all', cfg.bg)}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
      <span className={cn('text-xs font-semibold tabular-nums', cfg.color)}>{pct}%</span>
    </div>
  );
}

// ── Employee Table Row ─────────────────────────────────────
function TableRow({ emp, onView }: { emp: Employee; onView: (id: number) => void }) {
  const st = STATUS_CONFIG[emp.status] || STATUS_CONFIG['active'];

  return (
    <tr
      className="group border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/40 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
      onClick={() => onView(emp.id)}
    >
      {/* Avatar + Name */}
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <Avatar name={emp.full_name} src={emp.avatar_url} size="md" />
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              {emp.full_name || '—'}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500">{emp.email || '—'}</p>
          </div>
        </div>
      </td>
      {/* Title */}
      <td className="px-4 py-3">
        <p className="text-sm text-slate-700 dark:text-slate-300">{emp.designation || '—'}</p>
      </td>
      {/* Department */}
      <td className="px-4 py-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">{emp.department_name || 'Not Assigned'}</p>
      </td>
      {/* Branch */}
      <td className="px-4 py-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">{emp.branch || '—'}</p>
      </td>
      {/* Status */}
      <td className="px-4 py-3">
        <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ring-1 ring-inset ring-slate-200/50 dark:ring-slate-700/50', st.badge)}>
          <span className={cn('w-1.5 h-1.5 rounded-full', st.dot)} />
          {st.label}
        </span>
      </td>
    </tr>
  );
}

// ── Employee Card ──────────────────────────────────────────
function EmployeeCard({ emp, onView }: { emp: Employee; onView: (id: number) => void }) {
  const st = STATUS_CONFIG[emp.status] || STATUS_CONFIG['active'];
  return (
    <div
      onClick={() => onView(emp.id)}
      className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 card-elevated hover:-translate-y-0.5 hover:shadow-md dark:hover:border-slate-700 active:scale-[0.99] transition-all duration-200 cursor-pointer group"
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <Avatar name={emp.full_name} src={emp.avatar_url} size="lg" />
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors text-sm">
              {emp.full_name || '—'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{emp.designation || 'No designation'}</p>
          </div>
        </div>
        <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold ring-1 ring-inset ring-slate-200/50 dark:ring-slate-700/50', st.badge)}>
          <span className={cn('w-1.5 h-1.5 rounded-full', st.dot)} />
          {st.label}
        </span>
      </div>

      {/* Meta */}
      <div className="space-y-1.5 mb-4">
        {emp.department_name && (
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Building2 size={12} className="text-slate-400" /> {emp.department_name}
          </p>
        )}
        {emp.location && (
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <MapPin size={12} className="text-slate-400" /> {emp.location}
          </p>
        )}
        {emp.branch && (
          <p className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 font-medium bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 w-fit px-2 py-0.5 rounded-lg">
            <MapPin size={12} /> {emp.branch} Branch
          </p>
        )}
        {(emp.teams || []).length > 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <UsersRound size={12} className="text-slate-400" />
            {emp.teams!.slice(0, 2).map(t => t.name).join(', ')}
          </p>
        )}
      </div>

      {/* Workload */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">Workload</span>
          <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">{emp.workload_percentage || 0}%</span>
        </div>
        <WorkloadBar pct={emp.workload_percentage || 0} status={emp.workload_status || 'Healthy'} />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
        <div className="text-center">
          <p className="text-sm font-bold font-display tabular-nums text-slate-800 dark:text-slate-100">{emp.active_projects_count ?? 0}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Projects</p>
        </div>
        <div className="text-center">
          <p className="text-sm font-bold font-display tabular-nums text-slate-800 dark:text-slate-100">{emp.active_tasks_count ?? 0}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Tasks</p>
        </div>
        <div className="text-center">
          <p className={cn('text-sm font-bold font-display tabular-nums', (emp.overdue_tasks_count ?? 0) > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-slate-100')}>
            {emp.overdue_tasks_count ?? 0}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">Overdue</p>
        </div>
      </div>
    </div>
  );
}

import AddEmployeeWizard from './AddEmployeeWizard';

// ── Add Employee Wizard Handler ─────────────────────────────
function AddEmployeeModalWrapper({
  open, onClose, departments, employees
}: {
  open: boolean; onClose: () => void;
  departments: Department[]; employees: Employee[];
}) {
  const { orgId } = useAuthStore();
  const qc = useQueryClient();
  const [createdCredentials, setCreatedCredentials] = useState<{
    fullName: string;
    email: string;
    password: string;
    role: string;
    designation: string;
  } | null>(null);

  const mutation = useMutation({
    mutationFn: async (wizardData: any) => {
      const password = wizardData.initial_password?.trim() || 'pwd123';

      // 1) Register User with specified FANAM role
      const userRes = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('access_token')}` },
        body: JSON.stringify({
          email: wizardData.work_email,
          full_name: wizardData.full_name,
          password: password,
          role: wizardData.app_role || 'employee',
          organization_id: orgId
        }),
      });

      if (!userRes.ok) {
        const err = await userRes.json();
        throw new Error(err.detail || 'Failed to register account for employee');
      }

      const user = await userRes.json();

      // 2) Create Employee record tied to organization & hierarchy
      await orgApi.createEmployee({
        user_id: user.id,
        organization_id: orgId,
        department_id: wizardData.department_id ? Number(wizardData.department_id) : null,
        employee_code: wizardData.employee_code || null,
        designation: wizardData.designation || null,
        phone: wizardData.phone || null,
        location: wizardData.location || null,
        date_joined: wizardData.date_joined || null,
        employee_type: wizardData.employment_type || null,
        dob: wizardData.dob || null,
        blood_group: wizardData.blood_group || null,
        personal_email: wizardData.personal_email || null,
        emergency_contact: wizardData.emergency_contact || null,
        permanent_address: wizardData.current_address || null,
        branch: wizardData.branch || null,
        status: wizardData.employment_status ? wizardData.employment_status.toLowerCase() : 'active',
        reporting_manager_id: wizardData.reporting_manager_id ? Number(wizardData.reporting_manager_id) : null,
      });

      return {
        fullName: wizardData.full_name,
        email: wizardData.work_email,
        password: password,
        role: wizardData.app_role || 'employee',
        designation: wizardData.designation || '',
      };
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      setCreatedCredentials(data);
    },
  });

  return (
    <>
      <AddEmployeeWizard
        open={open && !createdCredentials}
        onClose={onClose}
        departments={departments}
        employees={employees}
        isSubmitting={mutation.isPending}
        onSubmit={async (data) => {
          await mutation.mutateAsync(data);
        }}
      />

      {createdCredentials && (
        <Modal
          open={true}
          onClose={() => {
            setCreatedCredentials(null);
            onClose();
          }}
          title="Employee Created Successfully"
          size="md"
        >
          <div className="p-6 space-y-5">
            <div className="flex items-center gap-3 p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="text-xs">
                <span className="font-bold">{createdCredentials.fullName}</span> has been created with role{' '}
                <span className="font-semibold uppercase">{createdCredentials.role}</span>.
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3 font-mono text-xs">
              <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                <span className="text-slate-500 font-sans font-medium">Work Email</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 select-all">{createdCredentials.email}</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-slate-500 font-sans font-medium">Login Password</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded border border-emerald-200 dark:border-emerald-800 select-all">
                  {createdCredentials.password}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Share these credentials with the employee. They can sign in at{' '}
              <span className="font-mono text-slate-700 dark:text-slate-300">/login</span>.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                onClick={() => {
                  const textToCopy = `FANAM Portal Credentials:\nEmail: ${createdCredentials.email}\nPassword: ${createdCredentials.password}\nLogin: ${window.location.origin}/login`;
                  navigator.clipboard.writeText(textToCopy);
                  toast.success('Credentials copied to clipboard!');
                }}
                className="flex items-center gap-1.5"
              >
                <Copy size={14} /> Copy Credentials
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setCreatedCredentials(null);
                  onClose();
                }}
              >
                Done
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}


// ── Main Page ──────────────────────────────────────────────
export default function PeoplePage() {
  const navigate = useNavigate();
  const { orgId } = useAuthStore();
  const [view, setView] = useState<'table' | 'card'>('table');
  const [search, setSearch] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [filterBranch, setFilterBranch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterWorkload, setFilterWorkload] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'workload' | 'tasks' | 'joined'>('name');
  const [addOpen, setAddOpen] = useState(false);

  const { data: rawEmployeesRes, isLoading: loadingEmps } = useQuery({
    queryKey: ['employees', orgId],
    queryFn: () => orgApi.employees(orgId!).then(res => res.data),
    enabled: !!orgId
  });

  const { data: departmentsRes, isLoading: loadingDepts } = useQuery({
    queryKey: ['departments', orgId],
    queryFn: () => orgApi.departments(orgId!).then(res => res.data),
    enabled: !!orgId
  });

  const rawEmployees = rawEmployeesRes || [];
  const departments = departmentsRes || [];
  const isLoading = loadingEmps || loadingDepts;

  const filtered = useMemo(() => {
    let list = [...rawEmployees];
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((e: any) =>
        e.full_name?.toLowerCase().includes(q) ||
        e.email?.toLowerCase().includes(q) ||
        e.designation?.toLowerCase().includes(q) ||
        e.department_name?.toLowerCase().includes(q) ||
        e.teams?.some((t: any) => t.name.toLowerCase().includes(q))
      );
    }
    if (filterDept) list = list.filter((e: any) => String(e.department_id) === filterDept);
    if (filterBranch) list = list.filter((e: any) => String(e.branch) === filterBranch);
    if (filterStatus) list = list.filter((e: any) => e.status === filterStatus);
    if (filterWorkload) list = list.filter((e: any) => e.workload_status === filterWorkload);
    list.sort((a, b) => {
      if (sortBy === 'workload') return (b.workload_percentage || 0) - (a.workload_percentage || 0);
      if (sortBy === 'tasks') return (b.active_tasks_count || 0) - (a.active_tasks_count || 0);
      if (sortBy === 'joined') return (b.date_joined || '').localeCompare(a.date_joined || '');
      return (a.full_name || '').localeCompare(b.full_name || '');
    });
    return list;
  }, [rawEmployees, search, filterDept, filterBranch, filterStatus, filterWorkload, sortBy]);

  const active = rawEmployees.filter((e: any) => e.status === 'active').length;

  return (
    <div className="w-full px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">People</h1>
            <p className="text-sm text-slate-500 mt-1">Manage your organization and understand who's doing what.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="primary" onClick={() => setAddOpen(true)}>
              <UserPlus size={15} /> Add Employee
            </Button>
          </div>
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
          {[
            { label: 'Total Employees', value: rawEmployees.length, icon: <Users size={18} />, color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50' },
            { label: 'Active', value: active, icon: <CheckCircle2 size={18} />, color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50' },
            { label: 'Overloaded', value: rawEmployees.filter((e: any) => e.workload_status === 'Overloaded').length, icon: <AlertTriangle size={18} />, color: 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50' },
            { label: 'On Leave', value: rawEmployees.filter((e: any) => e.status === 'on_leave').length, icon: <Clock size={18} />, color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50' },
          ].map(s => (
            <div key={s.label} className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4.5 flex items-center gap-3.5 card-elevated hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
              <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs', s.color)}>{s.icon}</div>
              <div>
                <p className="text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100 tracking-tight">{s.value}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-3 mb-5 flex-wrap">
        {/* Search */}
        <div className="flex items-center gap-2.5 flex-1 min-w-[200px] max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500/50 transition-all">
          <Search size={15} className="text-slate-400 flex-shrink-0" />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, email, team…"
            className="bg-transparent border-none outline-none text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 flex-1"
          />
        </div>

        {/* Filters */}
        <select
          value={filterDept} onChange={e => setFilterDept(e.target.value)}
          className="text-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        >
          <option value="">All Departments</option>
          {departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>

        <select
          value={filterBranch} onChange={e => setFilterBranch(e.target.value)}
          className="text-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        >
          <option value="">All Branches</option>
          <option value="Chennai">Chennai</option>
          <option value="Rasipuram">Rasipuram</option>
        </select>

        <select
          value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
          className="text-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="on_leave">On Leave</option>
          <option value="terminated">Deactivated</option>
          <option value="invited">Invited</option>
        </select>

        <select
          value={filterWorkload} onChange={e => setFilterWorkload(e.target.value)}
          className="text-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        >
          <option value="">All Workloads</option>
          <option value="Underutilized">Underutilized</option>
          <option value="Healthy">Healthy</option>
          <option value="High">High</option>
          <option value="Overloaded">Overloaded</option>
        </select>

        <select
          value={sortBy} onChange={e => setSortBy(e.target.value as any)}
          className="text-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        >
          <option value="name">Sort: Name</option>
          <option value="workload">Sort: Workload</option>
          <option value="tasks">Sort: Tasks</option>
          <option value="joined">Sort: Recently Joined</option>
        </select>

        <div className="ml-auto flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
          <button
            onClick={() => setView('table')}
            className={cn('p-2 rounded-lg transition-all', view === 'table' ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-xs' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300')}
            title="Table view"
          >
            <LayoutList size={16} />
          </button>
          <button
            onClick={() => setView('card')}
            className={cn('p-2 rounded-lg transition-all', view === 'card' ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-xs' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300')}
            title="Card view"
          >
            <LayoutGrid size={16} />
          </button>
        </div>
      </div>

      {/* Results count */}
      <p className="text-xs text-slate-400 mb-3 tabular-nums">
        {filtered.length} of {rawEmployees.length} employees
      </p>

      {/* Content */}
      {isLoading ? (
        view === 'table' ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs animate-pulse">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/80">
                  {['Employee', 'Job Title', 'Department', 'Branch', 'Status'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Skeleton className="w-10 h-10 rounded-xl" />
                        <div className="space-y-1.5">
                          <Skeleton className="h-4 w-32 rounded" />
                          <Skeleton className="h-3 w-40 rounded" />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Skeleton className="h-4 w-28 rounded" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-4 w-24 rounded" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-4 w-20 rounded" /></td>
                    <td className="px-4 py-3"><Skeleton className="h-6 w-20 rounded-lg" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-pulse">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-12 h-12 rounded-xl" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-4 w-3/4 rounded" />
                    <Skeleton className="h-3 w-1/2 rounded" />
                  </div>
                </div>
                <Skeleton className="h-3 w-full rounded" />
                <Skeleton className="h-3 w-4/5 rounded" />
                <Skeleton className="h-2 w-full rounded-full" />
                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <Skeleton className="h-8 w-full rounded-lg" />
                  <Skeleton className="h-8 w-full rounded-lg" />
                  <Skeleton className="h-8 w-full rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        )
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users size={22} />}
          title={search || filterDept || filterStatus ? 'No employees match your filters' : 'No employees yet'}
          description={search ? `No results for "${search}"` : 'Add your first employee to get started.'}
          action={<Button variant="primary" onClick={() => setAddOpen(true)} className="rounded-xl"><UserPlus size={14} />Add Employee</Button>}
        />
      ) : view === 'table' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/80">
                {['Employee', 'Job Title', 'Department', 'Branch', 'Status'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(emp => (
                <TableRow key={emp.id} emp={emp} onView={id => navigate(`/people/${id}`)} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(emp => (
            <EmployeeCard key={emp.id} emp={emp} onView={id => navigate(`/people/${id}`)} />
          ))}
        </div>
      )}

      <AddEmployeeModalWrapper
        open={addOpen}
        onClose={() => setAddOpen(false)}
        departments={departments as any}
        employees={rawEmployees}
      />

    </div>
  );
}
