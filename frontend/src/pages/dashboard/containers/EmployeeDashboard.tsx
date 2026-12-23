import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  DashboardShell,
  DashboardAttentionList,
  DashboardTaskList,
  UpcomingHolidaysWidget,
  EmployeeHeroBanner,
  ScheduleWidget,
  AttendanceClockCard,
  SparklineKPICard,
  DashboardDateFilter,
  type TimeframeOption,
} from '../../../components/dashboard';
import type { DashboardRoleConfig } from '../config/dashboardConfig';
import type { DashboardResponse } from '../../../types/dashboard';
import { useAuthStore } from '../../../stores/authStore';
import { taskApi } from '../../../services/api';
import { projectManagerService } from '../../../services/projectManagerService';
import { CheckCircle, Clock, Activity, Calendar } from 'lucide-react';

const TF_LABELS: Record<string, string> = {
  today: 'Today',
  week: 'This Week',
  month: 'This Month',
  year: 'This Year',
  custom: 'Custom Period',
};

export function EmployeeDashboard({ data }: { config: DashboardRoleConfig; data?: DashboardResponse }) {
  const { orgId } = useAuthStore();
  const [timeframe, setTimeframe] = useState<TimeframeOption>('today');
  const [customDate, setCustomDate] = useState<string | null>(null);

  const { data: summaryRes, isFetching: summaryFetching, refetch: refetchSummary } = useQuery({
    queryKey: ['empPmSummary', timeframe, customDate],
    queryFn: () => projectManagerService.getSummary(timeframe, customDate || undefined, customDate || undefined).then(res => res.data),
  });

  const { data: myTasksRes, isFetching: tasksFetching, refetch: refetchTasks } = useQuery({
    queryKey: ['myTasks', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      try {
        const res = await taskApi.myTasks(orgId);
        return Array.isArray(res.data) ? res.data : [];
      } catch { return []; }
    },
    enabled: !!orgId,
    staleTime: 1000 * 60 * 2,
  });

  const isRefreshing = summaryFetching || tasksFetching;
  const handleRefresh = () => {
    refetchSummary();
    refetchTasks();
  };

  const todayStr = new Date().toISOString().split('T')[0];

  const todayTasksList = useMemo(() => {
    if (data?.recent_tasks && data.recent_tasks.length > 0) return data.recent_tasks;
    if (myTasksRes && myTasksRes.length > 0) {
      const active = myTasksRes.filter((t: any) => t.status !== 'completed' && t.status !== 'cancelled');
      const sorted = active.sort((a: any, b: any) => {
        const aToday = a.due_date === todayStr || a.status === 'in_progress';
        const bToday = b.due_date === todayStr || b.status === 'in_progress';
        if (aToday && !bToday) return -1;
        if (!aToday && bToday) return 1;
        return 0;
      });
      return sorted.slice(0, 10).map((t: any) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority || 'medium',
        due_date: t.due_date,
      }));
    }
    return [];
  }, [data?.recent_tasks, myTasksRes, todayStr]);

  const allTasks: any[] = myTasksRes || [];
  const cats = summaryRes?.by_category || {};

  const completedCount = cats.completed_or_other !== undefined ? cats.completed_or_other : allTasks.filter((t: any) => t.status === 'completed').length;
  const inProgressCount = cats.in_progress !== undefined ? cats.in_progress : allTasks.filter((t: any) => t.status === 'in_progress').length;
  const overdueTasks    = allTasks.filter((t: any) => {
    if (t.status === 'completed' || t.status === 'cancelled') return false;
    if (!t.due_date) return false;
    return new Date(t.due_date) < new Date(todayStr);
  });
  const overdueCount    = cats.overdue !== undefined ? cats.overdue : overdueTasks.length;
  const dueTodayCount   = cats.due_today !== undefined ? cats.due_today : allTasks.filter((t: any) => t.due_date === todayStr && t.status !== 'completed').length;

  const todayKpi   = data?.summary_kpis?.find(k => k.id === 'today' || k.label?.toLowerCase().includes('today'));
  const taskCount  = todayKpi != null ? Number(todayKpi.value) || 0 : todayTasksList.filter(t => t.status !== 'completed')?.length ?? 0;

  return (
    <DashboardShell
      header={
        <EmployeeHeroBanner
          taskCount={taskCount}
          filter={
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
          }
        />
      }
    >
      <div className="space-y-6">
        {/* KPI Sparkline Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <SparklineKPICard
            label={timeframe === 'today' ? 'Due Today' : timeframe === 'week' ? 'Due This Week' : timeframe === 'month' ? 'Due This Month' : 'Due In Period'}
            value={dueTodayCount}
            icon={<Calendar size={17} className="text-blue-600 dark:text-blue-400" />}
            color="bg-blue-50 dark:bg-blue-950/50"
            accentColor="#3b82f6"
            sub={`${TF_LABELS[timeframe] || 'Period'} target`}
            drillDownTitle={timeframe === 'today' ? 'Due Today' : 'Due in Period'}
            drillDown={allTasks
              .filter((t: any) => t.status !== 'completed')
              .slice(0, 10)
              .map((t: any) => ({ title: t.title, sub: t.due_date ? `Due ${t.due_date}` : t.status, badge: t.priority || 'medium' }))
            }
          />
          <SparklineKPICard
            label="In Progress"
            value={inProgressCount}
            icon={<Activity size={17} className="text-amber-600 dark:text-amber-400" />}
            color="bg-amber-50 dark:bg-amber-950/50"
            accentColor="#f59e0b"
            sub="Active work"
          />
          <SparklineKPICard
            label="Overdue"
            value={overdueCount}
            icon={<Clock size={17} className="text-red-600 dark:text-red-400" />}
            color="bg-red-50 dark:bg-red-950/50"
            accentColor="#ef4444"
            sub={overdueCount > 0 ? 'Needs attention' : 'All clear!'}
            drillDownTitle="Overdue Tasks"
            drillDown={overdueTasks.map((t: any) => ({
              title: t.title,
              sub: t.due_date ? `Was due ${t.due_date}` : undefined,
              badge: t.priority || 'medium',
              badgeColor: 'bg-red-100 text-red-600',
            }))}
          />
          <SparklineKPICard
            label="Completed"
            value={completedCount}
            icon={<CheckCircle size={17} className="text-emerald-600 dark:text-emerald-400" />}
            color="bg-emerald-50 dark:bg-emerald-950/50"
            accentColor="#10b981"
            sub={completedCount > 0 ? 'Finished' : 'None yet'}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Left Column */}
          <div className="space-y-6">
            <DashboardTaskList tasks={todayTasksList} title="My Work Today" />
            <DashboardAttentionList items={data?.attention_items || []} />
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <AttendanceClockCard />
              <UpcomingHolidaysWidget daysAhead={30} compact={true} />
            </div>
            {/* <ScheduleWidget /> */}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

export default EmployeeDashboard;
