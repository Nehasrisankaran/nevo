import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { projectManagerService } from '../../../services/projectManagerService';
import {
  DashboardAttentionList,
  DashboardTaskList,
  DashboardVisualization,
  UpcomingHolidaysWidget,
  ScheduleWidget,
  ProjectHealthBoard,
  AttendanceClockCard,
  SparklineKPICard,
  DashboardDateFilter,
} from '../../../components/dashboard';
import type { TimeframeOption } from '../../../components/dashboard';
import { PageShell } from '../../../components/ui';
import type { DashboardRoleConfig } from '../config/dashboardConfig';
import type { DashboardResponse } from '../../../types/dashboard';
import {
  Activity, Target, AlertOctagon, Layers, ClipboardList, ChevronRight
} from 'lucide-react';

// ── 7-point sparkline seeder (trends toward the real value) ───────────────────
function seedSparkline(current: number): { label: string; value: number }[] {
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return labels.map((label, i) => ({
    label,
    value: Math.max(0, Math.round(current * (0.55 + Math.random() * 0.4) * ((i + 1) / 7))),
  }));
}

const TF_LABELS: Record<string, string> = {
  today: 'Today', week: 'This Week', month: 'This Month', year: 'This Year', custom: 'Custom Period',
};

export function ProjectManagerDashboard({ data }: { config: DashboardRoleConfig; data?: DashboardResponse }) {
  const [timeframe, setTimeframe] = useState<TimeframeOption>('week');
  const [customDate, setCustomDate] = useState<string | null>(null);

  const { data: summaryRes, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['pmDashSummary', timeframe, customDate],
    queryFn: () => projectManagerService.getSummary(
      timeframe,
      customDate || undefined,
      customDate || undefined
    ).then(res => res.data),
  });

  const projects   = summaryRes?.by_project  || {};
  const cats       = summaryRes?.by_category || {};
  const completed  = cats.completed_or_other || 0;
  const inProgress = cats.in_progress        || 0;
  const overdue    = cats.overdue            || 0;
  const dueToday   = cats.due_today          || 0;
  const yetToStart = cats.yet_to_start       || 0;

  // Backend already filters tasks by timeframe; sum all visible categories
  const total    = inProgress + overdue + yetToStart + dueToday + completed;
  const healthPct = total > 0 ? Math.max(0, Math.round(((total - overdue) / total) * 100)) : 100;

  // Drill-down items from the project map
  const projectDrillDown = Object.entries(projects).map(([name, counts]: [string, any]) => {
    const pTotal   = Object.values(counts as Record<string, number>)
      .reduce((a, b) => (a as number) + (b as number), 0) as number;
    const pOverdue = counts.overdue || 0;
    return {
      title: name,
      sub: `${pTotal} task${pTotal !== 1 ? 's' : ''}`,
      badge: pOverdue > 0 ? `${pOverdue} overdue` : 'On Track',
      badgeColor: pOverdue > 0
        ? 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400'
        : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
    };
  });

  const overdueDrillDown = (data?.recent_tasks || [])
    .filter((t: any) => t.status === 'overdue' || (t.due_date && new Date(t.due_date) < new Date() && t.status !== 'completed'))
    .map((t: any) => ({
      title: t.title,
      sub: t.due_date ? `Due ${t.due_date}` : undefined,
      badge: t.priority || 'medium',
      badgeColor: t.priority === 'high' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700',
    }));

  return (
    <PageShell>
      {/* ── PM Delivery Command Hero Banner with Integrated Date Filter ── */}
      <div className="relative z-20 rounded-2xl bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 p-6 sm:p-8 text-white shadow-xl shadow-blue-900/10 border border-blue-600/30 mb-8">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
              </span>
              <span className="text-xs uppercase font-bold tracking-wider text-blue-200">Delivery Command</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Project Delivery & Operations
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 mt-1 max-w-xl">
              Real-time delivery progress, milestone health, resource tracking, and risk control.
            </p>

            <div className="flex items-center gap-3 mt-4 flex-wrap">
              <Link
                to="/project-manager/all-tasks"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white text-[#1e3a8a] hover:bg-blue-50 text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition-all active:scale-95 group"
              >
                <ClipboardList size={15} className="text-[#1e3a8a]" />
                All Tasks
                <ChevronRight size={14} className="text-[#1e3a8a] group-hover:translate-x-0.5 transition-transform" />
              </Link>
              <Link
                to="/project-manager/utilization"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700/50 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-lg border border-blue-400/30 transition-all"
              >
                <Target size={15} />
                Resource Utilization
              </Link>
              <Link
                to="/project-manager/milestones"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700/50 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-lg border border-blue-400/30 transition-all"
              >
                <Layers size={15} />
                Milestones
              </Link>
            </div>
          </div>

          {/* Timeframe Selector & Interactive Calendar Filter inside banner */}
          <DashboardDateFilter
            timeframe={timeframe}
            onTimeframeChange={(tf, cDate) => {
              setTimeframe(tf);
              setCustomDate(cDate || null);
            }}
            customDate={customDate}
            onRefresh={refetch}
            isRefreshing={isFetching}
            dateRange={summaryRes?.date_range}
            variant="hero"
          />
        </div>
      </div>

      <div className="space-y-6">
        {/* ── KPI Cards with Sparklines ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <SparklineKPICard
            label="Total Tasks"
            value={total}
            icon={<Layers size={18} className="text-indigo-600 dark:text-indigo-400" />}
            color="bg-indigo-50 dark:bg-indigo-950/50"
            accentColor="#6366f1"
            sparkline={seedSparkline(total)}
            sub={TF_LABELS[timeframe] || 'Period'}
            drillDownTitle="All Projects"
            drillDown={projectDrillDown}
          />
          <SparklineKPICard
            label="In Progress"
            value={inProgress + dueToday}
            icon={<Activity size={18} className="text-sky-600 dark:text-sky-400" />}
            color="bg-sky-50 dark:bg-sky-950/50"
            accentColor="#0ea5e9"
            sparkline={seedSparkline(inProgress)}
            sub="Active deliverables"
          />
          <SparklineKPICard
            label="Overdue"
            value={overdue}
            icon={<AlertOctagon size={18} className="text-red-600 dark:text-red-400" />}
            color="bg-red-50 dark:bg-red-950/50"
            accentColor="#ef4444"
            sparkline={seedSparkline(overdue)}
            sub={overdue > 0 ? `${overdue} need attention` : 'All clear'}
            drillDownTitle="Overdue Tasks"
            drillDown={overdueDrillDown.length > 0 ? overdueDrillDown : [{ title: 'No overdue tasks', sub: 'Great work!' }]}
          />
          <SparklineKPICard
            label="Delivery Health"
            value={healthPct}
            unit="%"
            icon={<Target size={18} className="text-emerald-600 dark:text-emerald-400" />}
            color="bg-emerald-50 dark:bg-emerald-950/50"
            accentColor="#10b981"
            sparkline={seedSparkline(healthPct)}
            sub={healthPct >= 90 ? 'Excellent' : healthPct >= 70 ? 'Good' : 'Needs attention'}
          />
        </div>

        {/* ── Project Health Board + Attendance/Schedule ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <ProjectHealthBoard
            projects={projects}
            isLoading={isLoading}
            dateLabel={summaryRes?.date_range?.label}
            className="col-span-1 lg:col-span-2 min-h-[366px]"
          />
          <div className="flex flex-col gap-4 col-span-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <AttendanceClockCard onClick={() => { setTimeframe('today'); setCustomDate(null); }} />
              <UpcomingHolidaysWidget compact={true} />
            </div>
            {/* <ScheduleWidget /> */}
          </div>
        </div>

        {/* ── Tasks & Attention ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <DashboardTaskList tasks={data?.recent_tasks || []} title="Recent Delivery Tasks" />
          <DashboardAttentionList items={data?.attention_items || []} />
        </div>

        {/* ── Visualizations ── */}
        {data?.visualizations && data.visualizations.length > 0 && (
          <DashboardVisualization visualizations={data.visualizations} />
        )}
      </div>
    </PageShell>
  );
}

export default ProjectManagerDashboard;
