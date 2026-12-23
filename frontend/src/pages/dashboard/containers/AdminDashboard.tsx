import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { projectManagerService } from '../../../services/projectManagerService';
import {
  Activity, CheckCircle, AlertOctagon, Target,
  Users, RefreshCw, Layers, Briefcase, BarChart3,
  ChevronRight
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../../stores/authStore';
import { UpcomingHolidaysWidget, AttendanceClockCard, ScheduleWidget, ProjectHealthBoard, DashboardDateFilter } from '../../../components/dashboard';
import type { TimeframeOption } from '../../../components/dashboard';
import { PageShell } from '../../../components/ui';
import type { DashboardRoleConfig } from '../config/dashboardConfig';
import type { DashboardResponse } from '../../../types/dashboard';

function AnimatedCounter({ value, suffix = '' }: { value: number, suffix?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let start = 0;
    const end = value || 0;
    if (end === 0) { setCount(0); return; }

    const duration = 1000;
    const frameRate = 16;
    const totalFrames = Math.round(duration / frameRate);
    const increment = end / totalFrames;

    const timer = setInterval(() => {
      start += increment;
      if (start >= end) {
        setCount(end);
        clearInterval(timer);
      } else {
        setCount(Math.floor(start));
      }
    }, frameRate);
    return () => clearInterval(timer);
  }, [value]);
  return <span>{count}{suffix}</span>;
}


export function AdminDashboard(_props: { config?: DashboardRoleConfig, data?: DashboardResponse }) {
  const { user } = useAuthStore();
  const fullName = user?.full_name || 'there';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  const [timeframe, setTimeframe] = useState<TimeframeOption>('today');
  const [customDate, setCustomDate] = useState<string | null>(null);
  const [projectFilter, setProjectFilter] = useState<'all' | 'risk' | 'ontrack'>('all');

  const { data: summaryRes, isFetching: summaryFetching, refetch: refetchSummary } = useQuery({
    queryKey: ['pmSummary', timeframe, customDate],
    queryFn: () => projectManagerService.getSummary(timeframe, customDate || undefined, customDate || undefined).then(res => res.data),
  });

  const { data: utilRes, isFetching: utilFetching, refetch: refetchUtil } = useQuery({
    queryKey: ['pmUtil', timeframe, customDate],
    queryFn: () => projectManagerService.getUtilization(timeframe, customDate || undefined, customDate || undefined).then(res => res.data),
  });

  const { isFetching: tasksFetching, refetch: refetchTasks } = useQuery({
    queryKey: ['pmAllTasks', timeframe, customDate],
    queryFn: () => projectManagerService.getTasks({ timeframe, custom_start: customDate || undefined, custom_end: customDate || undefined }).then(res => res.data),
  });

  const isRefreshing = summaryFetching || utilFetching || tasksFetching;

  const handleRefresh = () => {
    refetchSummary();
    refetchUtil();
    refetchTasks();
  };

  const cats = summaryRes?.by_category || {};
  const completed  = cats.completed_or_other || 0;
  const inProgress = cats.in_progress        || 0;
  const overdue    = cats.overdue            || 0;
  const yetToStart = cats.yet_to_start       || 0;
  const dueToday   = cats.due_today          || 0;

  // Use backend-computed totals (already filtered by timeframe)
  const totalTasks       = inProgress + overdue + yetToStart + dueToday + completed;
  const projects         = summaryRes?.by_project || {};
  const totalProjects    = Object.keys(projects).length;
  // total_resources comes from /pm/summary — org employee count, no extra call needed
  const totalEmployees   = summaryRes?.total_resources ?? 0;
  const deliveryHealthPct = totalTasks > 0 ? Math.max(0, Math.round(((totalTasks - overdue) / totalTasks) * 100)) : 100;



  const projectList = Object.entries(projects).map(([name, counts]: [string, any]) => {
    const pTotal = Object.values(counts as Record<string, number>).reduce((a: number, b: number) => a + b, 0) as number;
    const pComp = counts.completed_or_other || 0;
    const pOverdue = counts.overdue || 0;
    const pInProgress = (counts.in_progress || 0) + (counts.due_today || 0);
    const pct = pTotal > 0 ? Math.round((pComp / pTotal) * 100) : 0;
    const isRisk = pOverdue > 0;
    const isOnTrack = !isRisk && pTotal > 0;
    return {
      name,
      total: pTotal,
      completed: pComp,
      overdue: pOverdue,
      inProgress: pInProgress,
      pct,
      isRisk,
      isOnTrack,
    };
  });

  const atRiskCount = projectList.filter(p => p.isRisk).length;
  const onTrackCount = projectList.filter(p => p.isOnTrack).length;

  const filteredProjects = projectList.filter(p => {
    if (projectFilter === 'risk') return p.isRisk;
    if (projectFilter === 'ontrack') return p.isOnTrack;
    return true;
  });



  return (
    <PageShell className="space-y-8 font-sans">
      {/* Organization Pulse Hero Banner */}
      <div className="relative z-20 w-full rounded-2xl bg-gradient-to-r from-[#1e3a8a] via-[#1d4ed8] to-[#2563eb] shadow-[0_12px_30px_-8px_rgba(30,58,138,0.3)] border border-blue-400/25 animate-in fade-in slide-in-from-top-4 duration-500">
        {/* Decorative Overlapping Semi-translucent Geometric Arches from Reference Image */}
        <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none select-none">
          <div className="absolute right-0 bottom-0 top-0 w-full sm:w-7/12 flex justify-end">
            <svg
              className="h-full w-auto min-w-[340px] max-w-full"
              viewBox="0 0 420 200"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              preserveAspectRatio="xMaxYMax meet"
            >
              <path
                d="M230 200V80C230 35.8172 265.817 0 310 0C354.183 0 390 35.8172 390 80V200H230Z"
                fill="#BFDBFE"
                fillOpacity="0.22"
              />
              <path
                d="M140 200V95C140 56.3401 171.34 25 210 25C248.66 25 280 56.3401 280 95V200H140Z"
                fill="#60A5FA"
                fillOpacity="0.38"
              />
              <path
                d="M60 200V120C60 86.8629 86.8629 60 120 60C153.137 60 180 86.8629 180 120V200H60Z"
                fill="#38BDF8"
                fillOpacity="0.55"
              />
            </svg>
          </div>
        </div>

        {/* Content Container */}
        <div className="relative z-10 p-7 sm:p-9 md:py-9 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 mb-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
              </span>
              <span className="text-xs uppercase font-bold tracking-wider text-blue-200">Organization Pulse</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {greeting}, {fullName}
            </h1>
            <p className="text-blue-100 text-xs sm:text-sm mt-1.5 font-normal">
              High-level overview of delivery milestones, team bandwidth, and open risks.
            </p>
            <div className="flex items-center gap-3 mt-5">
              <Link
                to="/analytics"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-white text-[#1e3a8a] text-xs sm:text-sm font-bold rounded-full shadow-md hover:shadow-xl hover:bg-blue-50 transition-all duration-200 hover:scale-105 active:scale-95 group cursor-pointer"
              >
                View Analytics
                <ChevronRight size={14} className="text-[#1e3a8a] group-hover:translate-x-0.5 transition-transform" />
              </Link>
              <Link
                to="/projects"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700/40 hover:bg-blue-700/60 text-white text-xs sm:text-sm font-semibold rounded-full border border-blue-400/30 transition-all"
              >
                All Projects
              </Link>
            </div>
          </div>

          {/* Timeframe Selector & Interactive Calendar Filter */}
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

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 animate-in fade-in slide-in-from-bottom-4 duration-700">
        {[
          { title: "Total Employees", val: totalEmployees, icon: <Users size={18} />, color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-950/50" },
          { title: "Projects in Motion", val: totalProjects, icon: <Briefcase size={18} />, color: "text-indigo-600 dark:text-indigo-400", bg: "bg-indigo-50 dark:bg-indigo-950/50" },
          { title: "Total Tasks", val: totalTasks, icon: <Layers size={18} />, color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-50 dark:bg-amber-950/50" },
          { title: "In Progress", val: inProgress, icon: <Activity size={18} />, color: "text-sky-600 dark:text-sky-400", bg: "bg-sky-50 dark:bg-sky-950/50" },
          { title: "Overdue Deadlines", val: overdue, icon: <AlertOctagon size={18} />, color: "text-red-600 dark:text-red-400", bg: "bg-red-50 dark:bg-red-950/50" },
          { title: "Completed Tasks", val: completed, icon: <CheckCircle size={18} />, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-50 dark:bg-emerald-950/50" },
        ].map((kpi, i) => (
          <div key={i} className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800/90 shadow-xs hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 group flex flex-col justify-between">
            <div className="flex justify-between items-start mb-2.5">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 leading-tight w-2/3">{kpi.title}</h3>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${kpi.bg} ${kpi.color} group-hover:scale-110 transition-transform shrink-0`}>
                {kpi.icon}
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              <AnimatedCounter value={kpi.val} />
            </div>
          </div>
        ))}
      </div>

      {/* Row 1: Project Health Board (Left 2 cols) & Clock / Holidays (Right 1 col) - Balanced Height */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-8 duration-700 delay-150 items-start">
        
        {/* Project Health Board (Full 2 Columns on Large Screens) - Sized to match Timer + Holidays */}
        <ProjectHealthBoard
          projects={projectList}
          isLoading={summaryFetching}
          dateLabel={summaryRes?.date_range?.label}
          className="col-span-1 lg:col-span-2 min-h-[366px]"
        />

        {/* Right side: Attendance Clock, Holidays, & Schedule */}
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
