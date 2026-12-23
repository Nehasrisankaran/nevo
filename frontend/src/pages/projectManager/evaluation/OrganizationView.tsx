import type { EmployeeEvaluationStats, DepartmentStats } from './types';
import { EvaluationKPICards } from './KPICards';
import { PerformanceSnapshotDonut, ProjectPerformanceChart, DepartmentInsightsChart } from './Charts';
import { Trophy, Briefcase, BarChart3, CheckCircle2 } from 'lucide-react';

interface OrganizationViewProps {
  stats: Record<string, EmployeeEvaluationStats>;
  deptStats: Record<string, DepartmentStats>;
  isLoading: boolean;
}

export const OrganizationView = ({ stats, deptStats, isLoading }: OrganizationViewProps) => {
  const employees = Object.values(stats);
  const departments = Object.values(deptStats);
  
  const totalEmployees = employees.length;
  
  const projects = new Set<string>();
  employees.forEach(emp => {
    if (emp.project_history) {
      emp.project_history.forEach(p => projects.add(p.name));
    }
  });
  const totalProjects = projects.size;

  const totalTasks = employees.reduce((acc, emp) => acc + emp.totalTasks, 0);
  const completedTasks = employees.reduce((acc, emp) => acc + emp.completedTasks, 0);
  const inProgressTasks = employees.reduce((acc, emp) => acc + emp.inProgressTasks, 0);
  const yetToStartTasks = employees.reduce((acc, emp) => acc + emp.yetToStartTasks, 0);
  const overdueTasks = employees.reduce((acc, emp) => acc + emp.overdueTasks, 0);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-slate-400 space-y-4">
        <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
        <p>Analyzing performance data...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-700">
      <EvaluationKPICards 
        totalEmployees={totalEmployees}
        totalProjects={totalProjects}
        totalTasks={totalTasks}
        completedTasks={completedTasks}
        inProgressTasks={inProgressTasks}
        yetToStartTasks={yetToStartTasks}
        overdueTasks={overdueTasks}
      />

      {/* Top Performers by Department */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-6 border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy size={18} className="text-amber-500" />
              Top Performers by Department
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Ranking based on tasks completed</p>
          </div>
          
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 rounded-lg text-xs font-semibold">
            <CheckCircle2 size={14} className="text-emerald-500" />
            <span>Tasks Completed</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {departments.sort((a,b) => a.name.localeCompare(b.name)).map(dept => {
            const topEmpWithCompleted = [...dept.employees]
              .filter(e => (e.completedTasks || 0) > 0)
              .sort((a, b) => (b.completedTasks || 0) - (a.completedTasks || 0))
              .slice(0, 3);
            
            const topEmp = topEmpWithCompleted.length > 0 
              ? topEmpWithCompleted 
              : [...dept.employees].sort((a, b) => (b.completedTasks || 0) - (a.completedTasks || 0)).slice(0, 3);
            
            if (topEmp.length === 0) return null;

            return (
              <div key={dept.name} className="border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/40">
                <div className="bg-slate-100/80 dark:bg-slate-800/80 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                  <h4 className="font-bold text-slate-800 dark:text-white text-sm tracking-tight">{dept.name}</h4>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topEmp.map((emp, idx) => (
                    <div key={emp.name} className="p-3 flex items-center justify-between hover:bg-white dark:hover:bg-slate-800/60 transition-colors">
                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold w-4 text-center ${idx === 0 ? 'text-amber-500' : idx === 1 ? 'text-slate-400' : 'text-amber-700'}`}>
                          #{idx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-[10px]">
                            {emp.name.substring(0, 2).toUpperCase()}
                          </div>
                          <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{emp.name}</span>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded">
                        {emp.completedTasks}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Project Performance */}
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-6 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] border border-slate-100 dark:border-slate-800 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-lime-400 to-blue-500"></div>
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Briefcase size={18} className="text-blue-500" />
                Project Comparison
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Task volume across active projects</p>
            </div>
          </div>
          <ProjectPerformanceChart stats={stats} />
        </div>

        {/* Department Insights */}
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-6 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] border border-slate-100 dark:border-slate-800 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-purple-500 to-indigo-500"></div>
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 size={18} className="text-indigo-500" />
                Department Insights
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Workload and performance by division</p>
            </div>
          </div>
          <DepartmentInsightsChart deptStats={deptStats} />
        </div>

      </div>
      
      {/* Organization Task Analysis */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-8 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] border border-slate-100 dark:border-slate-800 max-w-sm relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-blue-50/50 dark:from-blue-950/20 to-transparent pointer-events-none"></div>
        <div className="flex justify-between items-center mb-4 relative z-10">
          <div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-wide">Tasks</h3>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-widest mt-1">Status Overview</p>
          </div>
        </div>
        <PerformanceSnapshotDonut stats={stats} />
      </div>
      
    </div>
  );
};
