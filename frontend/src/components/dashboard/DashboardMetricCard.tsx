import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../utils';

export interface DashboardMetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub?: string;
  color: string;
  href?: string;
}
/* checking the DasdhBOard metric*/

export function DashboardMetricCard({
  icon, label, value, sub, color, href,
}: DashboardMetricCardProps) {
  const inner = (
    <div className={cn(
      "bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-5 sm:p-6 flex flex-col justify-between hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 h-full group shadow-xs",
      href && "cursor-pointer hover:border-blue-300 dark:hover:border-blue-700"
    )}>
      {/* Top Row: Label & Circular Icon Pill */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
          {label}
        </span>
        <div className={cn("w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform", color)}>
          {icon}
        </div>
      </div>

      {/* Middle: Prominent Hero Metric Value */}
      <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight my-2.5 tabular-nums">
        {value}
      </div>

      {/* Bottom: Context / Trend Pill */}
      <div>
        {sub ? (
          <span className="inline-flex items-center text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full">
            {sub}
          </span>
        ) : (
          <span className="inline-flex items-center text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full">
            Active
          </span>
        )}
      </div>
    </div>
  );

  return href ? <Link to={href} className="block h-full">{inner}</Link> : inner;
}
