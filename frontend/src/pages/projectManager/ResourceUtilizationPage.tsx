import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { projectManagerService } from '../../services/projectManagerService';
import { AlertTriangle, Activity, Users, Target, Clock, AlertCircle, Info } from 'lucide-react';

export default function ResourceUtilizationPage() {
  const [timeframe, setTimeframe] = useState('this_month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const { data: utilRes, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['pmUtilization', timeframe, customStart, customEnd],
    queryFn: () => projectManagerService.getUtilization(
      timeframe,
      timeframe === 'custom' ? customStart : undefined,
      timeframe === 'custom' ? customEnd : undefined
    ).then((res) => res.data),
  });

  const handleRefresh = () => {
    refetch();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Under-utilized': return 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50';
      case 'Optimal': return 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50';
      case 'Highly Utilized': return 'bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800/50';
      case 'Over Capacity': return 'bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800/50';
      default: return 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700';
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-1/3"></div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
          ))}
        </div>
        <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 max-w-7xl mx-auto">
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl p-6 text-center">
          <AlertTriangle size={32} className="text-red-500 mx-auto mb-2" />
          <p className="text-red-700 dark:text-red-400 font-semibold mb-2">Unable to load utilization metrics.</p>
          <button
            onClick={() => refetch()}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const team = utilRes?.team || {};
  const perEmployee = utilRes?.per_employee || [];
  const projects = utilRes?.projects || [];
  const dateRange = utilRes?.date_range || {};

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white dark:bg-[#131b2e] p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Resource Utilization</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Live capacity, allocation, and project utilization metrics</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800/90 p-1 rounded-lg border border-slate-200 dark:border-slate-700/80">
            {['today', 'this_week', 'this_month', 'custom'].map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all cursor-pointer ${
                  timeframe === tf 
                    ? 'bg-white dark:bg-[#1e293b] text-blue-700 dark:text-blue-400 shadow-xs border border-slate-200/80 dark:border-slate-700 font-semibold' 
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tf.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
              </button>
            ))}
          </div>

          {timeframe === 'custom' && (
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/60 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <input 
                type="date" 
                className="text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1 outline-none focus:border-blue-500"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
              <span className="text-slate-400">-</span>
              <input 
                type="date" 
                className="text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1 outline-none focus:border-blue-500"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </div>
          )}

          <button
            onClick={handleRefresh}
            disabled={isFetching}
            className="px-4 py-2 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm flex items-center gap-2 transition-all disabled:opacity-70 cursor-pointer"
          >
            <Activity size={16} className={isFetching ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Auto-adjusted date range banner */}
      {dateRange.auto_adjusted && (
        <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-xl p-4 flex items-start gap-3">
          <Info size={18} className="text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">
              Showing data from the latest available period
            </p>
            <p className="text-xs text-blue-600 dark:text-blue-400/90 mt-0.5">
              No task data found for the selected timeframe. Automatically showing: <span className="font-bold">{dateRange.label}</span>
            </p>
          </div>
        </div>
      )}

      {/* Date range label (non-auto) */}
      {!dateRange.auto_adjusted && dateRange.label && (
        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium bg-slate-50 dark:bg-slate-800/60 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700/80 inline-block">
          📅 {dateRange.label}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Team */}
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800/90 shadow-xs hover:-translate-y-0.5 transition-all flex flex-col justify-between group">
          <div>
            <div className="flex justify-between items-start mb-3">
              <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-tight">Total Team</h3>
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 group-hover:scale-105 transition-transform flex items-center justify-center">
                <Users size={18} />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-slate-800 dark:text-white tracking-tight">
              {team.total_employees || 0}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Workload Status</span>
            <span className="bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50 px-2.5 py-0.5 rounded-full font-semibold text-[11px]">
              {team.under_utilized_count || 0} Under-utilized
            </span>
          </div>
        </div>

        {/* Card 2: Capacity vs Allocated */}
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800/90 shadow-xs hover:-translate-y-0.5 transition-all flex flex-col justify-between group">
          <div>
            <div className="flex justify-between items-start mb-3">
              <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-tight">Capacity vs Allocated</h3>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform flex items-center justify-center">
                <Clock size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold text-slate-800 dark:text-white tracking-tight">{team.total_allocated_hours || 0}</span>
              <span className="text-sm text-slate-400 dark:text-slate-500 font-semibold">/ {team.total_available_capacity || 0} hrs</span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Remaining Capacity</span>
            <span className="text-emerald-700 dark:text-emerald-300 font-bold text-[11px] bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/50 px-2.5 py-0.5 rounded-full">
              {team.total_remaining_capacity || 0} hrs
            </span>
          </div>
        </div>

        {/* Card 3: Overall Utilization */}
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800/90 shadow-xs hover:-translate-y-0.5 transition-all flex flex-col justify-between group">
          <div>
            <div className="flex justify-between items-start mb-3">
              <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-tight">Overall Utilization</h3>
              <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition-transform flex items-center justify-center">
                <Target size={18} />
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-indigo-700 dark:text-indigo-400 tracking-tight">{team.overall_utilization_percentage || 0}%</span>
              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">Target: 70–100%</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mt-2.5 overflow-hidden">
              <div
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  (team.overall_utilization_percentage || 0) > 100 ? 'bg-red-500' : (team.overall_utilization_percentage || 0) < 70 ? 'bg-amber-400' : 'bg-indigo-600 dark:bg-indigo-500'
                }`}
                style={{ width: `${Math.min(team.overall_utilization_percentage || 0, 100)}%` }}
              />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Efficiency Index</span>
            <span className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
              {(team.overall_utilization_percentage || 0) >= 70 && (team.overall_utilization_percentage || 0) <= 100 ? 'Optimal' : (team.overall_utilization_percentage || 0) > 100 ? 'Overload' : 'Low Allocation'}
            </span>
          </div>
        </div>

        {/* Card 4: Over Capacity */}
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800/90 shadow-xs hover:-translate-y-0.5 transition-all flex flex-col justify-between group">
          <div>
            <div className="flex justify-between items-start mb-3">
              <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-tight">Over Capacity</h3>
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 group-hover:scale-105 transition-transform flex items-center justify-center">
                <AlertCircle size={18} />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-red-600 dark:text-red-400 tracking-tight">
              {team.over_capacity_count || 0}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Highly Utilized</span>
            <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 px-2.5 py-0.5 rounded-full font-semibold text-[11px]">
              {team.highly_utilized_count || 0} Members
            </span>
          </div>
        </div>
      </div>

      {/* 1. Developer Capacity Breakdown (First) */}
      <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs flex flex-col">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white text-lg">Developer Capacity Breakdown</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Individual engineer workload, capacity limits, and allocation</p>
          </div>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full border border-slate-200/60 dark:border-slate-700">
            {perEmployee.length} Members
          </span>
        </div>
        {perEmployee.length === 0 ? (
          <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-sm">
            <AlertTriangle size={24} className="text-slate-400 dark:text-slate-500 mx-auto mb-2" />
            <p className="font-semibold text-slate-700 dark:text-slate-300">No utilization data found for the selected period.</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Try selecting a different timeframe or check if tasks have assigned dates.</p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold text-[11px] uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3.5 px-6">Developer</th>
                <th className="py-3.5 px-4 text-right">Capacity (hrs)</th>
                <th className="py-3.5 px-4 text-right">Allocated (hrs)</th>
                <th className="py-3.5 px-6">Utilization</th>
                <th className="py-3.5 px-4 text-center">Tasks</th>
                <th className="py-3.5 px-4 text-center">Projects</th>
                <th className="py-3.5 px-6">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
              {perEmployee.map((d: any, idx: number) => (
                <tr key={idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group">
                  <td className="py-3.5 px-6">
                    <div className="font-semibold text-slate-900 dark:text-white">{d.resource}</div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 font-normal">{d.email}</div>
                  </td>
                  <td className="py-3.5 px-4 text-right text-slate-600 dark:text-slate-300">{d.available_capacity_hours}</td>
                  <td className="py-3.5 px-4 text-right font-semibold text-slate-900 dark:text-white">{d.allocated_hours}</td>
                  <td className="py-3.5 px-6">
                    <div className="flex items-center gap-3">
                      <div className="w-28 bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden flex-shrink-0">
                        <div
                          className={`h-1.5 rounded-full ${
                            d.utilization_percentage > 100 ? 'bg-red-500' : d.utilization_percentage < 70 ? 'bg-amber-400' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(d.utilization_percentage, 100)}%` }}
                        ></div>
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-200 w-10">{d.utilization_percentage}%</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 text-xs font-bold">
                      {d.total_tasks || 0}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold">
                      {d.projects_count}
                    </span>
                  </td>
                  <td className="py-3.5 px-6">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] uppercase font-bold border ${getStatusColor(d.status)}`}>
                      {d.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* 2. Project Allocation (Down / Below) */}
      <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs flex flex-col">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white text-lg">Project Allocation</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Resource distribution and hours allocated across active projects</p>
          </div>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full border border-slate-200/60 dark:border-slate-700">
            {projects.length} Projects
          </span>
        </div>
        <div className="p-5">
          {projects.length === 0 ? (
            <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-sm">
              No project allocations found for the selected period.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((p: any) => (
                <div key={p.project_id} className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs transition-all bg-white dark:bg-slate-900/60 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start mb-2 gap-2">
                      <h3 className="font-bold text-slate-900 dark:text-white text-sm line-clamp-1" title={p.project_name}>
                        {p.project_name}
                      </h3>
                      <span className="text-xs font-bold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-0.5 rounded-full border border-indigo-100 dark:border-indigo-900/50 whitespace-nowrap flex-shrink-0">
                        {p.project_allocation_percentage}%
                      </span>
                    </div>

                    <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mt-2 mb-3 overflow-hidden">
                      <div
                        className="bg-indigo-600 dark:bg-indigo-500 h-1.5 rounded-full transition-all"
                        style={{ width: `${Math.min(p.project_allocation_percentage || 0, 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Allocated</p>
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{p.project_allocated_hours} <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">hrs</span></p>
                    </div>
                    <div className="w-px h-6 bg-slate-200 dark:bg-slate-800" />
                    <div className="text-right">
                      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Team Size</p>
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center justify-end gap-1">
                        <Users size={13} className="text-slate-400 dark:text-slate-500" />
                        {p.employee_count} <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">members</span>
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
