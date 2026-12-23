import { useState } from 'react';
import { useHybridTasks } from '../../hooks/useHybridTasks';
import { useAuthStore } from '../../stores/authStore';

import { Search, AlertTriangle, Layers } from 'lucide-react';

export default function AllTasksPage() {
  const { orgId } = useAuthStore();
  const [projectFilter, setProjectFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTask, setSelectedTask] = useState<any | null>(null);

  const { tasks: allTasks, isLoading, error, refetch } = useHybridTasks(orgId ?? undefined) as any;

  // Apply filters manually since the hook fetches everything
  const tasks = allTasks.filter((t: any) => {
    if (projectFilter && !t.project?.toLowerCase().includes(projectFilter.toLowerCase())) return false;
    if (assigneeFilter && !t.assignee?.toLowerCase().includes(assigneeFilter.toLowerCase())) return false;
    if (statusFilter && !t.status?.toLowerCase().includes(statusFilter.toLowerCase())) return false;
    return true;
  });

  const filteredTasks = tasks.filter((t: any) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (t.task && t.task.toLowerCase().includes(q)) ||
      (t.assignee && t.assignee.toLowerCase().includes(q)) ||
      (t.project && t.project.toLowerCase().includes(q)) ||
      (t.module && t.module.toLowerCase().includes(q))
    );
  });

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">All Tasks</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Comprehensive list of all tasks across backend project sheets</p>
        </div>
        <div className="text-sm font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-lg shadow-sm">
          Total Tasks: <span className="text-blue-600 dark:text-blue-400 font-bold">{filteredTasks.length}</span>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search task, assignee, project..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <input
          type="text"
          placeholder="Filter by Project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 w-44"
        />

        <input
          type="text"
          placeholder="Filter by Assignee"
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 w-44"
        />

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 w-44"
        >
          <option value="" className="dark:bg-slate-900">All Statuses</option>
          <option value="in progress" className="dark:bg-slate-900">In Progress</option>
          <option value="yet to start" className="dark:bg-slate-900">Yet to Start</option>
          <option value="completed" className="dark:bg-slate-900">Completed</option>
          <option value="delayed" className="dark:bg-slate-900">Delayed / Blocked</option>
        </select>
      </div>

      {/* Tasks Table */}
      {isLoading ? (
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-4 animate-pulse">
          <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/3 mx-auto"></div>
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2 mx-auto"></div>
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-2/3 mx-auto"></div>
        </div>
      ) : error ? (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl p-6 text-center">
          <AlertTriangle size={32} className="text-red-500 mx-auto mb-2" />
          <p className="text-red-700 dark:text-red-400 font-semibold mb-2">Unable to load project tasks.</p>
          <button
            onClick={() => refetch()}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium"
          >
            Retry Connection
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <Layers size={40} className="text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">No tasks found</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">Try adjusting your filters or search query.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 font-semibold text-xs uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3.5 px-4">Task / Module</th>
                  <th className="py-3.5 px-4">Project</th>
                  <th className="py-3.5 px-4">Assignee</th>
                  <th className="py-3.5 px-4">Status</th>

                  <th className="py-3.5 px-4">ETA</th>
                  <th className="py-3.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-medium">
                {filteredTasks.map((t: any, idx: number) => {
                  const isCompleted = t.status?.toLowerCase().includes('complete') || t.status?.toLowerCase().includes('done');
                  return (
                    <tr key={t.row_id || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{t.task}</div>
                        {t.module && t.module !== '-' && (
                          <span className="text-xs text-slate-400 dark:text-slate-500 block font-normal">Module: {t.module}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-medium">
                        <span className="px-2 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs">
                          {t.project}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200">{t.assignee}</td>
                      <td className="py-3.5 px-4">
                        <div
                          className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-full capitalize ${
                            isCompleted
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                              : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60'
                          }`}
                        >
                          {t.status || 'Unknown'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-mono text-xs">{t.eta_str || '-'}</td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => setSelectedTask(t)}
                          className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold px-2 py-1 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded transition-colors"
                        >
                          View Drawer
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Task Drawer */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white dark:bg-[#131b2e] border-l border-slate-200 dark:border-slate-800 h-full shadow-2xl p-6 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">{selectedTask.project}</span>
                <button
                  onClick={() => setSelectedTask(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm font-bold px-2 py-1 rounded-md"
                >
                  ✕ Close
                </button>
              </div>

              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{selectedTask.task}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">{selectedTask.description !== '-' ? selectedTask.description : 'No description provided.'}</p>

              <div className="space-y-4 text-sm">
                <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Assignee</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedTask.assignee}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Status</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedTask.status}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Start Date</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{selectedTask.start_date_str || '-'}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">ETA / Due Date</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{selectedTask.eta_str || '-'}</span>
                </div>
                <div className="py-2">
                  <span className="text-slate-500 dark:text-slate-400 font-medium block mb-1">Remarks</span>
                  <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-700 dark:text-slate-300 font-mono">
                    {selectedTask.remarks !== '-' ? selectedTask.remarks : 'No remarks logged yet.'}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setSelectedTask(null)}
                className="w-full py-2.5 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
