import { useState } from 'react';
import { useOrganizationPerformance } from '../../hooks/performance/usePerformance';
import { Users, Target, Briefcase, CheckCircle, BarChart2, Download } from 'lucide-react';
import { api } from '../../services/api';
import { toast } from '../../stores/notificationStore';

export default function OrganizationDashboardPage() {
  const { data, isLoading, error } = useOrganizationPerformance();
  const [isDownloading, setIsDownloading] = useState(false);

  const downloadPdf = async () => {
    if (!data) return;
    setIsDownloading(true);
    try {
      const response = await api.get('/performance/organization/report.pdf', {
        responseType: 'blob',
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'organization_performance_report.pdf');
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      toast.success('Organization performance report downloaded successfully');
    } catch (err: any) {
      toast.error('Failed to download organization report PDF');
    } finally {
      setIsDownloading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse w-full">
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl w-full"></div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => <div key={i} className="h-32 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>)}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="w-full">
        <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 p-4 rounded-xl border border-red-200 dark:border-red-900/50 text-sm">
          Failed to load organization performance data. Ensure you have the right permissions.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">
            Org Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Overview of organizational goals, departmental health, and performance distribution.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={downloadPdf}
            disabled={isDownloading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all font-semibold text-xs shadow-sm hover:shadow cursor-pointer disabled:opacity-50 active:scale-95"
          >
            <Download size={15} />
            <span>{isDownloading ? 'Generating...' : 'Download PDF Report'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <KpiCard title="Total Employees" value={data.kpis.total_employees} icon={<Users className="text-blue-500" size={18} />} />
        <KpiCard title="Active Projects" value={data.kpis.active_projects} icon={<Briefcase className="text-blue-500" size={18} />} />
        <KpiCard title="Active Goals" value={data.kpis.active_goals} icon={<Target className="text-blue-500" size={18} />} />
        <KpiCard title="Completed Goals" value={data.kpis.completed_goals} icon={<CheckCircle className="text-emerald-500" size={18} />} />
        <KpiCard title="Avg Goal Progress" value={`${(data.kpis.average_goal_progress || 0).toFixed(1)}%`} icon={<BarChart2 className="text-amber-500" size={18} />} />
        <KpiCard title="Avg Performance" value={(data.kpis.average_performance_score || 0).toFixed(1)} icon={<Target className="text-purple-500" size={18} />} />
      </div>

      <div className="bg-white dark:bg-[#131b2e] p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Department Breakdown</h2>
        
        {data.departments.length === 0 ? (
          <div className="text-center py-8 text-slate-400 bg-slate-50/60 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-sm">
            No department data available.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
                  <th className="pb-3 font-semibold">Department</th>
                  <th className="pb-3 font-semibold text-center">Employees</th>
                  <th className="pb-3 font-semibold text-center">Goals</th>
                  <th className="pb-3 font-semibold text-right">Avg Progress</th>
                  <th className="pb-3 font-semibold text-right">Avg Score</th>
                </tr>
              </thead>
              <tbody className="text-xs sm:text-sm divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.departments.map(dept => (
                  <tr key={dept.department_id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 font-semibold text-slate-900 dark:text-white">{dept.department_name}</td>
                    <td className="py-3.5 text-center text-slate-600 dark:text-slate-300 tabular-nums">{dept.employee_count}</td>
                    <td className="py-3.5 text-center text-slate-600 dark:text-slate-300 tabular-nums">{dept.goal_count}</td>
                    <td className="py-3.5 text-right tabular-nums">
                      <span className="font-semibold text-blue-600 dark:text-blue-400">{dept.average_goal_progress.toFixed(1)}%</span>
                    </td>
                    <td className="py-3.5 text-right tabular-nums">
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">{dept.average_performance_score.toFixed(1)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({ title, value, icon }: any) {
  return (
    <div className="bg-white dark:bg-[#131b2e] p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
      <div className="flex items-start justify-between mb-3">
        <div className="p-2 bg-slate-50 dark:bg-slate-800/80 rounded-xl">{icon}</div>
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">{value}</div>
        <div className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-semibold">{title}</div>
      </div>
    </div>
  );
}
