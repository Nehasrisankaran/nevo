import type { DashboardKPI } from '../../types/dashboard';
import { DashboardMetricCard } from './DashboardMetricCard';
import { Activity, CheckCircle, BarChart3, Users, Folder, Clock, Calendar, ShieldAlert, Target } from 'lucide-react';

// Maps KPI labels/ids to appropriate generic icons and colors matching reference
function getKpiVisuals(kpi: DashboardKPI) {
  const id = kpi.id.toLowerCase();
  const label = kpi.label.toLowerCase();
  
  if (id.includes('today') || label.includes('today')) return { icon: <Calendar size={18} className="text-blue-600 dark:text-blue-400" />, color: 'bg-blue-50 dark:bg-blue-950/50' };
  if (id.includes('overdue') || label.includes('overdue')) return { icon: <Clock size={18} className="text-red-600 dark:text-red-400" />, color: 'bg-red-50 dark:bg-red-950/50' };
  if (id.includes('completed') || label.includes('completed')) return { icon: <CheckCircle size={18} className="text-emerald-600 dark:text-emerald-400" />, color: 'bg-emerald-50 dark:bg-emerald-950/50' };
  if (id.includes('health') || label.includes('health') || label.includes('target')) return { icon: <Target size={18} className="text-indigo-600 dark:text-indigo-400" />, color: 'bg-indigo-50 dark:bg-indigo-950/50' };
  if (id.includes('progress') || label.includes('progress')) return { icon: <Activity size={18} className="text-sky-600 dark:text-sky-400" />, color: 'bg-sky-50 dark:bg-sky-950/50' };
  if (id.includes('team') || label.includes('team') || label.includes('employee')) return { icon: <Users size={18} className="text-purple-600 dark:text-purple-400" />, color: 'bg-purple-50 dark:bg-purple-950/50' };
  if (id.includes('project') || label.includes('project')) return { icon: <Folder size={18} className="text-amber-600 dark:text-amber-400" />, color: 'bg-amber-50 dark:bg-amber-950/50' };
  if (id.includes('risk') || label.includes('risk')) return { icon: <ShieldAlert size={18} className="text-rose-600 dark:text-rose-400" />, color: 'bg-rose-50 dark:bg-rose-950/50' };

  return { icon: <BarChart3 size={18} className="text-slate-600 dark:text-slate-400" />, color: 'bg-slate-100 dark:bg-slate-800' };
}

export function DashboardKPIGrid({ kpis }: { kpis: DashboardKPI[] }) {
  if (!kpis || kpis.length === 0) return null;
  
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {kpis.map(kpi => {
        const { icon, color } = getKpiVisuals(kpi);
        return (
          <DashboardMetricCard
            key={kpi.id}
            label={kpi.label}
            value={kpi.value}
            sub={kpi.trend}
            icon={icon}
            color={color}
          />
        );
      })}
    </div>
  );
}
