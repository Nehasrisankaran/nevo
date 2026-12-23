import { useState, useEffect } from 'react';
import { ArrowLeft, Briefcase, RefreshCw, Save, Activity, Clock, CheckSquare, ListTodo, AlertTriangle, Target, Users } from 'lucide-react';
import type { EmployeeEvaluationStats } from './types';
import { IndividualRadarChart } from './Charts';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from 'recharts';

interface IndividualViewProps {
  employee: EmployeeEvaluationStats;
  onBack: () => void;
  skillsRes: any;
  loadingSkills?: boolean;
  onGenerate: (name: string) => void;
  isGenerating: boolean;
  onSaveSkills: (data: { strengths: string; weaknesses: string }) => void;
  isSaving: boolean;
}

export const IndividualView = ({ employee, onBack, skillsRes, loadingSkills: _loadingSkills, onGenerate, isGenerating, onSaveSkills, isSaving }: IndividualViewProps) => {
  const [editStrengths, setEditStrengths] = useState(skillsRes?.strengths || '');
  const [editWeaknesses, setEditWeaknesses] = useState(skillsRes?.weaknesses || '');

  useEffect(() => {
    if (skillsRes) {
      setEditStrengths(skillsRes.strengths || '');
      setEditWeaknesses(skillsRes.weaknesses || '');
    }
  }, [skillsRes]);

  // Task Status Data
  const taskStatusData = [
    { name: 'Completed', value: employee.completedTasks, color: '#10b981' },
    { name: 'In Progress', value: employee.inProgressTasks, color: '#3b82f6' },
    { name: 'Yet to Start', value: employee.yetToStartTasks, color: '#f59e0b' },
    { name: 'Overdue', value: employee.overdueTasks, color: '#ef4444' }
  ].filter(d => d.value > 0);

  // Delivery Data
  const onTimeCount = employee.completedTasks + employee.inProgressTasks + employee.yetToStartTasks;
  const delayedCount = employee.overdueTasks;

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-8 duration-500">

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-[#131b2e] p-6 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)]">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="p-2 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors cursor-pointer"
          >
            <ArrowLeft size={20} className="text-slate-600 dark:text-slate-300" />
          </button>
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border-2 border-indigo-100 dark:border-indigo-800/80 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-xl">
              {employee.name.substring(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">{employee.name}</h2>
              <div className="flex items-center gap-3 text-sm font-medium mt-1">
                <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                  <Briefcase size={14} /> {employee.department}
                </span>
                <span className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                  <Users size={14} /> {employee.role}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPIs Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Assigned Tasks</p>
            <ListTodo size={16} className="text-slate-400 dark:text-slate-500" />
          </div>
          <p className="text-3xl font-black text-slate-800 dark:text-white">{employee.totalTasks}</p>
        </div>

        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Completed</p>
            <CheckSquare size={16} className="text-emerald-500" />
          </div>
          <p className="text-3xl font-black text-slate-800 dark:text-white">{employee.completedTasks}</p>
        </div>

        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Completion Rate</p>
            <Target size={16} className="text-indigo-500" />
          </div>
          <p className="text-3xl font-black text-slate-800 dark:text-white">{employee.completionRate}%</p>
        </div>

        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">On-Time Delivery</p>
            <Clock size={16} className="text-emerald-500" />
          </div>
          <p className="text-3xl font-black text-slate-800 dark:text-white">{employee.onTimeDelivery}%</p>
        </div>

        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">In Progress</p>
            <Activity size={16} className="text-blue-500" />
          </div>
          <p className="text-3xl font-black text-slate-800 dark:text-white">{employee.inProgressTasks}</p>
        </div>

        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Yet To Start</p>
            <Clock size={16} className="text-amber-500" />
          </div>
          <p className="text-3xl font-black text-slate-800 dark:text-white">{employee.yetToStartTasks}</p>
        </div>

        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Overdue</p>
            <AlertTriangle size={16} className="text-red-500" />
          </div>
          <p className="text-3xl font-black text-slate-800 dark:text-white">{employee.overdueTasks}</p>
        </div>

        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Current Workload</p>
            <Activity size={16} className="text-indigo-500" />
          </div>
          <p className="text-3xl font-black text-slate-800 dark:text-white">{employee.workload}</p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Task Status */}
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-6">Task Status Breakdown</h3>
          <div className="h-[250px]">
            {taskStatusData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={taskStatusData}
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {taskStatusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)' }}
                  />
                  <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400 text-sm">No task data available</div>
            )}
          </div>
        </div>

        {/* Delivery Analysis */}
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-6">Delivery Analysis</h3>
          <div className="flex flex-col h-[250px] justify-center space-y-6">
            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">On-Time Tasks</span>
                <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{onTimeCount}</span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500" style={{ width: `${employee.totalTasks > 0 ? (onTimeCount / employee.totalTasks) * 100 : 0}%` }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Delayed / Overdue</span>
                <span className="text-xl font-bold text-red-600 dark:text-red-400">{delayedCount}</span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-red-500" style={{ width: `${employee.totalTasks > 0 ? (delayedCount / employee.totalTasks) * 100 : 0}%` }}></div>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-xl border border-slate-100 dark:border-slate-800 text-center">
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">On-Time Delivery %</p>
              <p className="text-3xl font-black text-slate-800 dark:text-white">{employee.onTimeDelivery}%</p>
            </div>
          </div>
        </div>

        {/* Workload Analysis (Radar) */}
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">Workload Analysis</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Utilization across different dimensions</p>
          <div className="h-[220px]">
            <IndividualRadarChart stats={employee} />
          </div>
        </div>
      </div>

      {/* Project Breakdown Table */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-6">Project Performance</h3>
        <div className="overflow-auto flex-1">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500 dark:text-slate-400 uppercase bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-medium rounded-tl-lg">Project & Timeline</th>
                <th className="px-4 py-3 font-medium text-center">Status</th>
                <th className="px-4 py-3 font-medium text-center">Assigned Tasks</th>
                <th className="px-4 py-3 font-medium text-center">Completed</th>
                <th className="px-4 py-3 font-medium text-center">Overdue</th>
                <th className="px-4 py-3 font-medium text-center">Completion Rate</th>
                <th className="px-4 py-3 font-medium text-center rounded-tr-lg">Contribution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(!employee.project_history || employee.project_history.length === 0) ? (
                <tr>
                  <td colSpan={8} className="text-center py-6 text-slate-400">No active projects found</td>
                </tr>
              ) : employee.project_history.map((proj, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                    <div>{proj.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-normal mt-0.5">
                      {proj.assignedFrom ? new Date(proj.assignedFrom).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : 'N/A'} &rarr; {proj.assignedUntil ? new Date(proj.assignedUntil).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : 'Present'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase ${proj.status === 'Active' ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                      {proj.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-300">{proj.totalTasks}</td>
                  <td className="px-4 py-3 text-center text-emerald-600 dark:text-emerald-400 font-medium">{proj.completedTasks}</td>
                  <td className="px-4 py-3 text-center text-red-600 dark:text-red-400">{proj.overdueTasks > 0 ? proj.overdueTasks : '-'}</td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <span className="font-bold text-slate-700 dark:text-slate-300 w-8">{proj.completionRate}%</span>
                      <div className="w-16 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className={`h-full ${proj.completionRate >= 80 ? 'bg-emerald-500' : proj.completionRate >= 50 ? 'bg-blue-500' : 'bg-amber-500'}`} style={{ width: `${proj.completionRate}%` }}></div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-indigo-600 dark:text-indigo-400">{proj.contributionPercentage}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Skills Matrix */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-6 border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] space-y-4">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Skills & Evaluation Matrix</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">AI-assisted or manual input for performance evaluations</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onGenerate(employee.name)}
              disabled={isGenerating}
              className="px-3 py-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 font-medium text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw size={14} className={isGenerating ? 'animate-spin' : ''} />
              <span>{isGenerating ? 'Generating...' : 'Auto Generate'}</span>
            </button>
            <button
              onClick={() => onSaveSkills({ strengths: editStrengths, weaknesses: editWeaknesses })}
              disabled={isSaving}
              className="px-3 py-2 bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white font-medium text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Save size={14} />
              <span>Save Manual Edits</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-emerald-800 dark:text-emerald-400 uppercase tracking-wider">
              Strengths & Accomplishments
            </label>
            <textarea
              rows={6}
              value={editStrengths}
              onChange={(e) => setEditStrengths(e.target.value)}
              placeholder="Enter technical strengths, accomplishments, etc..."
              className="w-full p-3 bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 rounded-xl text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none transition-shadow"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-amber-800 dark:text-amber-400 uppercase tracking-wider">
              Areas for Growth & Skill Gaps
            </label>
            <textarea
              rows={6}
              value={editWeaknesses}
              onChange={(e) => setEditWeaknesses(e.target.value)}
              placeholder="Enter areas for improvement..."
              className="w-full p-3 bg-amber-50/40 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-xl text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none transition-shadow"
            />
          </div>
        </div>
      </div>

    </div>
  );
};
