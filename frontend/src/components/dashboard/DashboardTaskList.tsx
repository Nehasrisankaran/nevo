import { Link } from 'react-router-dom';
import type { DashboardTaskItem } from '../../types/dashboard';
import { CheckCircle2, ChevronRight } from 'lucide-react';

export function DashboardTaskList({ tasks, title = "My Work Today" }: { tasks: DashboardTaskItem[], title?: string }) {
  const taskList = tasks || [];

  return (
    <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-6 shadow-xs flex flex-col min-h-[360px]">
      {/* Top Header: Title, Count Pill & 'View all >' link matching reference */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-2">
        <div className="flex items-center gap-2.5">
          <h3 className="font-bold text-slate-900 dark:text-white text-base">
            {title}
          </h3>
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
            {taskList.length} active
          </span>
        </div>
        <Link
          to="/my-work"
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 inline-flex items-center gap-0.5 group transition-colors"
        >
          View all
          <ChevronRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>

      {taskList.length === 0 ? (
        <div className="p-8 text-center text-slate-400 text-sm flex-1 flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center mb-3">
            <CheckCircle2 size={24} className="text-slate-400 dark:text-slate-500" />
          </div>
          <p className="font-semibold text-slate-700 dark:text-slate-300">All caught up!</p>
          <p className="text-xs text-slate-400 mt-1">No tasks scheduled for today.</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-grow overflow-y-auto max-h-[320px] custom-scrollbar">
          {taskList.map(t => {
            const isCompleted = t.status === 'completed';
            const priorityLower = (t.priority || 'medium').toLowerCase();
            
            return (
              <div
                key={t.id}
                className="py-3 px-2 flex items-center justify-between hover:bg-slate-50/80 dark:hover:bg-slate-800/50 rounded-xl transition-all duration-150 group"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  {/* Circular Checkbox Toggle */}
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isCompleted
                        ? 'bg-emerald-500 text-white'
                        : 'border-2 border-slate-300 dark:border-slate-600 group-hover:border-blue-500'
                    }`}
                  >
                    {isCompleted && <CheckCircle2 size={14} className="stroke-[3]" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-semibold truncate ${
                      isCompleted
                        ? 'line-through text-slate-400 dark:text-slate-500'
                        : 'text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors'
                    }`}>
                      {t.title}
                    </p>
                  </div>
                </div>

                {/* Meta pills on right */}
                <div className="flex items-center gap-2 shrink-0 ml-3">
                  {/* Priority Pill */}
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                    priorityLower === 'high' || priorityLower === 'urgent'
                      ? 'bg-rose-50 text-rose-600 border-rose-200/60 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900/50'
                      : priorityLower === 'medium'
                      ? 'bg-amber-50 text-amber-700 border-amber-200/60 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-900/50'
                      : 'bg-blue-50 text-blue-700 border-blue-200/60 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-900/50'
                  }`}>
                    {t.priority ? t.priority.charAt(0).toUpperCase() + t.priority.slice(1) : 'Normal'}
                  </span>

                  {/* Project / Due Date info */}
                  {t.due_date && (
                    <span className="text-xs text-slate-400 font-medium hidden sm:inline-block">
                      Due {t.due_date}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
