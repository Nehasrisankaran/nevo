import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  AlertOctagon,
  CheckCircle2,
  ChevronRight,
  TrendingUp,
  Activity,
  Layers,
  ArrowUpRight
} from 'lucide-react';
import { cn } from '../../utils';

export interface ProjectHealthItem {
  id?: string | number;
  name: string;
  total: number;
  completed: number;
  inProgress: number;
  overdue: number;
  pct: number;
  isRisk: boolean;
  isOnTrack: boolean;
}

export interface ProjectHealthBoardProps {
  projects?: ProjectHealthItem[] | Record<string, any>;
  isLoading?: boolean;
  className?: string;
  maxHeight?: string;
  dateLabel?: string;
}

export function ProjectHealthBoard({
  projects: propProjects,
  isLoading = false,
  className,
  maxHeight = "max-h-[260px]",
  dateLabel,
}: ProjectHealthBoardProps) {
  const [filter, setFilter] = useState<'all' | 'risk' | 'ontrack' | 'completed'>('all');

  // Normalize project list from array or dictionary
  const projectList: ProjectHealthItem[] = useMemo(() => {
    if (!propProjects) return [];

    if (Array.isArray(propProjects)) {
      return propProjects;
    }

    return Object.entries(propProjects).map(([name, counts]: [string, any]) => {
      const pTotal = Object.values(counts as Record<string, number>).reduce((a: number, b: number) => a + b, 0) as number;
      const pComp = counts.completed_or_other || counts.completed || 0;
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
  }, [propProjects]);

  const atRiskCount = useMemo(() => projectList.filter(p => p.isRisk).length, [projectList]);
  const onTrackCount = useMemo(() => projectList.filter(p => p.isOnTrack && p.pct < 100).length, [projectList]);
  const completedCount = useMemo(() => projectList.filter(p => p.pct === 100).length, [projectList]);

  const filteredProjects = useMemo(() => {
    switch (filter) {
      case 'risk':
        return projectList.filter(p => p.isRisk);
      case 'ontrack':
        return projectList.filter(p => p.isOnTrack && p.pct < 100);
      case 'completed':
        return projectList.filter(p => p.pct === 100);
      case 'all':
      default:
        return projectList;
    }
  }, [projectList, filter]);

  return (
    <div
      className={cn(
        "bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between transition-all",
        className
      )}
    >
      <div>
        {/* Header with Insight-Driven Title (SKILL.md Principle) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3.5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <BarChart3 size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                    Project Health Board
                  </h3>
                  {dateLabel && (
                    <span className="px-2 py-0.5 text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 rounded-md border border-blue-200/60 dark:border-blue-800/60">
                      {dateLabel}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time delivery progress & risks across all projects
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Filters (SKILL.md Step 3 & 5) */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl text-xs font-semibold self-start sm:self-auto select-none">
            <button
              onClick={() => setFilter('all')}
              className={cn(
                "px-2.5 py-1 rounded-lg transition-all cursor-pointer",
                filter === 'all'
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              )}
            >
              All ({projectList.length})
            </button>
            <button
              onClick={() => setFilter('risk')}
              className={cn(
                "px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer",
                filter === 'risk'
                  ? "bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-400 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-rose-600"
              )}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
              At Risk ({atRiskCount})
            </button>
            <button
              onClick={() => setFilter('ontrack')}
              className={cn(
                "px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer",
                filter === 'ontrack'
                  ? "bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-emerald-600"
              )}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              On Track ({onTrackCount})
            </button>
            <button
              onClick={() => setFilter('completed')}
              className={cn(
                "px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer",
                filter === 'completed'
                  ? "bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-400 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-purple-600"
              )}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
              Done ({completedCount})
            </button>
          </div>
        </div>

        {/* Projects List */}
        <div className={cn("space-y-2.5 overflow-y-auto pr-1 custom-scrollbar", maxHeight)}>
          {isLoading ? (
            <div className="space-y-3 py-4">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500 text-xs">
              <Activity size={24} className="mx-auto mb-2 opacity-40" />
              No projects match the selected filter.
            </div>
          ) : (
            filteredProjects.map((p, i) => (
              <div
                key={p.name}
                className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/80 hover:border-indigo-100 dark:hover:border-indigo-900/50 hover:bg-indigo-50/20 dark:hover:bg-indigo-950/20 transition-all group"
              >
                <div className="flex justify-between items-start mb-2">
                  <div className="min-w-0 pr-2 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to="/projects"
                        className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors inline-flex items-center gap-1"
                      >
                        {p.name}
                        <ArrowUpRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                      </Link>

                      {/* Semantic Color Coding Status (SKILL.md Step 5) */}
                      {p.isRisk ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-900/40 shrink-0">
                          <AlertOctagon size={10} /> At Risk ({p.overdue} delayed)
                        </span>
                      ) : p.pct === 100 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border border-purple-200/60 dark:border-purple-900/40 shrink-0">
                          <CheckCircle2 size={10} /> Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-900/40 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> On Track
                        </span>
                      )}
                    </div>

                    {/* Task Breakdown Metadata */}
                    <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
                        <Layers size={11} className="text-slate-400" />
                        {p.total} tasks
                      </span>
                      <span>•</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{p.completed} completed</span>
                      <span>•</span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-medium">{p.inProgress} in progress</span>
                      {p.overdue > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-rose-600 dark:text-rose-400 font-bold">{p.overdue} overdue</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Progress % Pill */}
                  <span className={cn(
                    "text-xs font-bold px-2 py-0.5 rounded-lg border tabular-nums shrink-0",
                    p.pct === 100
                      ? "bg-purple-50 text-purple-700 border-purple-200/60 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-900/50"
                      : p.isRisk
                      ? "bg-rose-50 text-rose-700 border-rose-200/60 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50"
                      : "bg-slate-100 text-slate-700 border-slate-200/60 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                  )}>
                    {p.pct}%
                  </span>
                </div>

                {/* Smooth Progress Bar with semantic status color */}
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-700",
                      p.isRisk
                        ? "bg-amber-500"
                        : p.pct === 100
                        ? "bg-purple-600"
                        : "bg-indigo-600"
                    )}
                    style={{ width: `${p.pct}%`, transitionDelay: `${i * 35}ms` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Footer Insight & Navigation */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs text-slate-500 dark:text-slate-400 mt-2">
        <span className="text-[11px] inline-flex items-center gap-1">
          <TrendingUp size={12} className="text-slate-400" />
          Showing {filteredProjects.length} of {projectList.length} active projects
        </span>
        <Link
          to="/projects"
          className="font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 inline-flex items-center gap-1 text-[11px] group"
        >
          View All Projects
          <ChevronRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>
    </div>
  );
}
