import type { DashboardAttentionItem } from '../../types/dashboard';
import { AlertCircle, Clock, Info, AlertTriangle } from 'lucide-react';
import { cn } from '../../utils';

export function DashboardAttentionList({ items }: { items: DashboardAttentionItem[] }) {
  if (!items || items.length === 0) {
    return (
      <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-6 text-center text-slate-500 h-full flex flex-col items-center justify-center shadow-xs">
        <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-3">
          <Info size={20} className="text-slate-400 dark:text-slate-500" />
        </div>
        <p className="font-semibold text-slate-700 dark:text-slate-300 text-sm">All caught up!</p>
        <p className="text-xs text-slate-400 mt-1">Nothing requires your immediate attention.</p>
      </div>
    );
  }

  const getSeverityStyles = (severity: string) => {
    switch(severity) {
      case 'critical': return 'bg-red-50 text-red-700 border-red-200/60 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/50';
      case 'high': return 'bg-rose-50 text-rose-700 border-rose-200/60 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50';
      case 'low': return 'bg-slate-50 text-slate-700 border-slate-200/60 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
      default: return 'bg-amber-50 text-amber-700 border-amber-200/60 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50';
    }
  };

  const getIcon = (severity: string) => {
    switch(severity) {
      case 'critical': return <AlertCircle size={16} className="text-red-500" />;
      case 'high': return <AlertTriangle size={16} className="text-rose-500" />;
      case 'low': return <Info size={16} className="text-slate-400" />;
      default: return <Clock size={16} className="text-amber-500" />;
    }
  };

  return (
    <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-6 shadow-xs flex flex-col">
      <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800 mb-3">
        <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
          <AlertCircle size={17} className="text-rose-500" />
          Requires Attention
        </h3>
        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
          {items.length} items
        </span>
      </div>
      <div className="space-y-2.5 flex-grow overflow-y-auto max-h-[280px] custom-scrollbar">
        {items.map(item => (
          <div key={item.id} className={cn("p-3.5 rounded-xl border text-sm flex justify-between items-center transition-all", getSeverityStyles(item.severity))}>
             <div className="flex items-center gap-3 min-w-0">
               {getIcon(item.severity)}
               <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{item.title}</div>
                  <div className="text-xs opacity-75 capitalize mt-0.5">{item.type}</div>
               </div>
             </div>
             {item.due_date && <div className="text-xs font-semibold px-2.5 py-1 bg-white/70 dark:bg-black/30 rounded-lg shrink-0 ml-3">{item.due_date}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
