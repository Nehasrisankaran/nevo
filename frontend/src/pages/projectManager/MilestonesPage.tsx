import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { projectManagerService } from '../../services/projectManagerService';
import { useHybridMilestones } from '../../hooks/useHybridMilestones';
import { useAuthStore } from '../../stores/authStore';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { Plus, Layers } from 'lucide-react';

export default function MilestonesPage() {
  const { orgId } = useAuthStore();
  const queryClient = useQueryClient();
  const [projectFilter, setProjectFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    project: '',
    week_start_date: new Date().toISOString().split('T')[0],
    target_milestone: '',
    deadline: '',
    dependencies: '',
    achieved: false,
    achievement_notes: '',
    risks_faced: '',
  });

  const { milestones: allMilestones, isLoading } = useHybridMilestones(orgId ?? undefined);

  // Filter based on selected project
  const milestones = allMilestones.filter((m: any) => {
    if (projectFilter && !m.project?.toLowerCase().includes(projectFilter.toLowerCase())) return false;
    return true;
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => projectManagerService.createMilestone(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pmMilestones'] });
      setShowModal(false);
      setFormData({
        project: '',
        week_start_date: new Date().toISOString().split('T')[0],
        target_milestone: '',
        deadline: '',
        dependencies: '',
        achieved: false,
        achievement_notes: '',
        risks_faced: '',
      });
    },
  });


  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Milestones & Weekly Targets</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Track key project deliverable goals, deadlines, and achievement status</p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors flex items-center gap-2 cursor-pointer"
        >
          <Plus size={16} />
          <span>Add Target Milestone</span>
        </button>
      </div>

      {/* Filter */}
      <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-center gap-3">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Filter Project:</span>
        <input
          type="text"
          placeholder="Enter project name..."
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-64"
        />
      </div>

      {isLoading ? (
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center animate-pulse space-y-4">
          <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/4 mx-auto"></div>
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3 mx-auto"></div>
        </div>
      ) : milestones.length === 0 ? (
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <Layers size={40} className="text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800 dark:text-white">No Milestones Found</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">There are no target milestones matching your criteria.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {milestones.map((m: any) => (
            <div key={m.id} className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/50 text-blue-700 dark:text-blue-400 text-xs font-bold rounded-md">
                  {m.project}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                    m.achieved 
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50' 
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50'
                  }`}
                >
                  {m.achieved ? 'Achieved' : 'In Progress'}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{m.target_milestone}</h3>
                <SourceBadge source={m.source} />
              </div>

              <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 font-mono mt-2">
                <div>Week Start: {m.week_start_date}</div>
                {m.deadline && <div>Deadline: {m.deadline}</div>}
              </div>

              {m.dependencies && (
                <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2 rounded border border-slate-100 dark:border-slate-800">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Dependencies:</span> {m.dependencies}
                </div>
              )}

              {m.risks_faced && (
                <div className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 p-2 rounded border border-red-100 dark:border-red-900/40">
                  <span className="font-semibold text-red-700 dark:text-red-300">Risks:</span> {m.risks_faced}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Creation Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#131b2e] rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create Milestone Target</h2>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Project Name *</label>
                <input
                  type="text"
                  required
                  value={formData.project}
                  onChange={(e) => setFormData({ ...formData, project: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Week Start Date *</label>
                <input
                  type="date"
                  required
                  value={formData.week_start_date}
                  onChange={(e) => setFormData({ ...formData, week_start_date: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Target Milestone *</label>
                <textarea
                  required
                  rows={2}
                  value={formData.target_milestone}
                  onChange={(e) => setFormData({ ...formData, target_milestone: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-blue-500"
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Deadline</label>
                <input
                  type="date"
                  value={formData.deadline}
                  onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Dependencies</label>
                <input
                  type="text"
                  value={formData.dependencies}
                  onChange={(e) => setFormData({ ...formData, dependencies: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => createMutation.mutate(formData)}
                disabled={createMutation.isPending || !formData.project || !formData.target_milestone}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-medium rounded-lg text-sm cursor-pointer"
              >
                {createMutation.isPending ? 'Saving...' : 'Save Milestone'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
