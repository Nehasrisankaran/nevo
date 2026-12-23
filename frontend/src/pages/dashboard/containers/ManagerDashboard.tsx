import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Users, CheckCircle, AlertOctagon, Activity, Layers,
  ChevronRight, Calendar, ClipboardList
} from 'lucide-react';
import { useAuthStore } from '../../../stores/authStore';
import { projectManagerService } from '../../../services/projectManagerService';
import {
  ActionCenterWidget,
  AttendanceClockCard,
  UpcomingHolidaysWidget,
  ScheduleWidget,
  SparklineKPICard,
  DashboardDateFilter,
} from '../../../components/dashboard';
import type { TimeframeOption } from '../../../components/dashboard';
import { PageShell } from '../../../components/ui';
import type { DashboardRoleConfig } from '../config/dashboardConfig';
import type { DashboardResponse } from '../../../types/dashboard';

interface ManagerDashboardProps {
  config?: DashboardRoleConfig;
  data?: DashboardResponse;
  user?: any;
}

export function ManagerDashboard({ data, user: propUser }: ManagerDashboardProps) {
  const { user: authUser } = useAuthStore();
  const user = propUser || authUser;

  const [timeframe, setTimeframe] = useState<TimeframeOption>('today');
  const [customDate, setCustomDate] = useState<string | null>(null);

  // Time-based dynamic greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const fullName = user?.full_name || 'Team Leader';

  // Live Pulse Queries
  const { data: summaryRes, isFetching: summaryFetching, refetch: refetchSummary } = useQuery({
    queryKey: ['managerPmSummary', timeframe, customDate],
    queryFn: () => projectManagerService.getSummary(timeframe, customDate || undefined, customDate || undefined).then(res => res.data),
  });

  const { data: tasksRes, isFetching: tasksFetching, refetch: refetchTasks } = useQuery({
    queryKey: ['managerPmTasks', timeframe, customDate],
    queryFn: () => projectManagerService.getTasks({ timeframe, custom_start: customDate || undefined, custom_end: customDate || undefined }).then(res => res.data),
  });

  const isRefreshing = summaryFetching || tasksFetching;

  const handleRefresh = () => {
    refetchSummary();
    refetchTasks();
  };

  const isHR = user?.role === 'hr';
  const roleLabel = isHR ? 'HR & Workforce Command' : 'Manager Command';
  const roleSubtitle = isHR
    ? 'Review organization leave requests, track team operations, and support workforce delivery.'
    : 'Review team leaves, manage upcoming task deadlines, and keep deliverables on track.';

  const cats = summaryRes?.by_category || {};
  const completed  = cats.completed_or_other || 0;
  const inProgress = cats.in_progress        || 0;
  const overdue    = cats.overdue            || 0;
  const dueToday   = cats.due_today          || 0;
  const yetToStart = cats.yet_to_start       || 0;

  // total_tasks = all non-outside-window tasks returned by the backend for this timeframe
  const totalTasks  = inProgress + overdue + yetToStart + dueToday + completed;
  const teamMembers = summaryRes?.team_members_count || (data?.summary_kpis?.find(k => k.id === 'team_size')?.value) || 0;

  const allTasks: any[] = tasksRes?.tasks || data?.recent_tasks || [];

  return (
    <PageShell>
      {/* Hero Banner with Welcome & Actions */}
      <div className="relative z-20 rounded-2xl bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 p-6 sm:p-8 text-white shadow-xl shadow-blue-900/10 border border-blue-600/30 mb-8">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
              </span>
              <span className="text-xs uppercase font-bold tracking-wider text-blue-200">{roleLabel}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {greeting}, {fullName}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 mt-1">
              {roleSubtitle}
            </p>

            <div className="flex items-center gap-3 mt-4 flex-wrap">
              <Link
                to="/project-manager/all-tasks"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white text-[#1e3a8a] hover:bg-blue-50 text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition-all active:scale-95 group"
              >
                <ClipboardList size={15} className="text-[#1e3a8a]" />
                {isHR ? 'All Tasks' : 'Team Tasks'}
                <ChevronRight size={14} className="text-[#1e3a8a] group-hover:translate-x-0.5 transition-transform" />
              </Link>
              <Link
                to="/attendance"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700/50 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-lg border border-blue-400/30 transition-all"
              >
                <Calendar size={15} />
                Leave Approvals
              </Link>
              {isHR && (
                <Link
                  to="/people"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700/50 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-lg border border-blue-400/30 transition-all"
                >
                  <Users size={15} />
                  Employees
                </Link>
              )}
            </div>
          </div>

          {/* Timeframe Selector & Interactive Calendar Filter inside banner */}
          <DashboardDateFilter
            timeframe={timeframe}
            customDate={customDate}
            dateRange={summaryRes?.date_range}
            isRefreshing={isRefreshing}
            onTimeframeChange={(tf, cDate) => {
              setTimeframe(tf);
              setCustomDate(cDate || null);
            }}
            onRefresh={handleRefresh}
            variant="hero"
          />
        </div>
      </div>

      {/* KPI Sparkline Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 animate-in fade-in slide-in-from-bottom-4 duration-700 mb-6">
        <SparklineKPICard
          label={isHR ? 'Total Employees' : 'Team Members'}
          value={teamMembers}
          icon={<Users size={17} className="text-blue-600 dark:text-blue-400" />}
          color="bg-blue-50"
          accentColor="#3b82f6"
          sub="Active members"
        />
        <SparklineKPICard
          label="Total Tasks"
          value={totalTasks}
          icon={<Layers size={17} className="text-indigo-600 dark:text-indigo-400" />}
          color="bg-indigo-50"
          accentColor="#6366f1"
          sub="This period"
        />
        <SparklineKPICard
          label="In Progress"
          value={inProgress + dueToday}
          icon={<Activity size={17} className="text-amber-600 dark:text-amber-400" />}
          color="bg-amber-50"
          accentColor="#f59e0b"
          sub="Active"
        />
        <SparklineKPICard
          label="Overdue"
          value={overdue}
          icon={<AlertOctagon size={17} className="text-red-600 dark:text-red-400" />}
          color="bg-red-50"
          accentColor="#ef4444"
          sub={overdue > 0 ? 'Need attention' : 'All clear'}
        />
        <SparklineKPICard
          label="Completed"
          value={completed}
          icon={<CheckCircle size={17} className="text-emerald-600 dark:text-emerald-400" />}
          color="bg-emerald-50"
          accentColor="#10b981"
          sub="Finished"
        />
      </div>

      {/* Main Operations Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-8 duration-700 delay-150">
        <div className="col-span-1 lg:col-span-2">
          <ActionCenterWidget tasks={allTasks} className="h-full" />
        </div>
        <div className="flex flex-col gap-4 col-span-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AttendanceClockCard
              onClick={() => {
                setTimeframe('today');
                setCustomDate(null);
              }}
              className="rounded-2xl border-slate-100 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] cursor-pointer"
            />
            <UpcomingHolidaysWidget daysAhead={30} compact={true} className="rounded-2xl border-slate-100 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)]" />
          </div>
          {/* <ScheduleWidget className="rounded-2xl border-slate-100 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)]" /> */}
        </div>
      </div>
    </PageShell>
  );
}

export default ManagerDashboard;
