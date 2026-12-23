import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, orgApi } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useGoalFormStore } from '../../stores/goalFormStore';
import { toast } from '../../stores/notificationStore';
import { Target, Plus, Building2, User, Filter, Loader2, Target as TargetIcon, CheckCircle2, AlertTriangle, Award, X, Calendar, FileText, ChevronRight, GitFork, Layers } from 'lucide-react';

export default function GoalManagementPage() {
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [selectedGoal, setSelectedGoal] = useState<any | null>(null);
  const { isOpen: isCreateModalOpen, setIsOpen: setIsCreateModalOpen } = useGoalFormStore();

  const { data: goals, isLoading } = useQuery({
    queryKey: ['performance-goals', levelFilter],
    queryFn: async () => {
      const params: any = {};
      if (levelFilter !== 'all') {
        params.level = levelFilter;
      }
      const res = await api.get('/performance/goals', { params });
      return res.data;
    }
  });

  // All authenticated roles can attempt to create a goal; backend & form restrictions enforce what level they can create.
  const canCreateGoals = true;

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-96">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const totalGoals = goals?.length || 0;
  const onTrackCount = goals?.filter((g: any) => g.status === 'on_track').length || 0;
  const atRiskCount = goals?.filter((g: any) => ['at_risk', 'behind'].includes(g.status)).length || 0;
  const achievedCount = goals?.filter((g: any) => g.status === 'achieved').length || 0;

  return (
    <div className="space-y-6 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">
            Goals & OKRs
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage organizational, departmental, and individual goals across teams.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Filter size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="pl-8 pr-4 py-2 bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-2xs hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
            >
              <option value="all">All Levels</option>
              <option value="organization">Organization Goals</option>
              <option value="department">Department Goals</option>
              <option value="individual">Individual Goals</option>
            </select>
          </div>
          {canCreateGoals && (
            <button
              onClick={() => {
                setIsCreateModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all font-semibold text-xs shadow-sm hover:shadow cursor-pointer active:scale-95"
            >
              <Plus size={15} />
              <span>New Goal</span>
            </button>
          )}
        </div>
      </div>

      {/* Goal Metrics Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Goals</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">{totalGoals}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Target size={20} />
          </div>
        </div>
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">On Track</p>
            <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{onTrackCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 size={20} />
          </div>
        </div>
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">At Risk / Behind</p>
            <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">{atRiskCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <AlertTriangle size={20} />
          </div>
        </div>
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Achieved</p>
            <p className="text-xl font-bold text-violet-600 dark:text-violet-400 mt-0.5">{achievedCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <Award size={20} />
          </div>
        </div>
      </div>

      {/* Goals Grid or Rich Empty State */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {goals?.map((goal: any) => (
          <GoalCard key={goal.id} goal={goal} onClick={() => setSelectedGoal(goal)} />
        ))}
        {(!goals || goals.length === 0) && (
          <div className="col-span-full py-16 px-6 text-center bg-white dark:bg-[#131b2e] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs flex flex-col items-center justify-center">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/50 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-4 shadow-2xs">
              <TargetIcon size={28} />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">No Goals Found</h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mt-1 mb-6 leading-relaxed">
              {levelFilter !== 'all' 
                ? `There are no active ${levelFilter} goals currently defined. Adjust your filter or create a new goal.`
                : 'There are no active goals matching your criteria. Start by creating organizational, departmental, or individual goals.'}
            </p>
            {canCreateGoals && (
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs transition-all shadow-sm hover:shadow cursor-pointer active:scale-95"
              >
                <Plus size={15} />
                <span>Create Your First Goal</span>
              </button>
            )}
          </div>
        )}
      </div>

      {isCreateModalOpen && (
        <CreateGoalModal onClose={() => setIsCreateModalOpen(false)} />
      )}

      {selectedGoal && (
        <GoalDetailsModal
          goal={selectedGoal}
          allGoals={goals || []}
          onSelectGoal={(g: any) => setSelectedGoal(g)}
          onClose={() => setSelectedGoal(null)}
        />
      )}
    </div>
  );
}

function GoalCard({ goal, onClick }: { goal: any; onClick: () => void }) {
  const getLevelIcon = () => {
    switch (goal.goal_level) {
      case 'organization': return <Building2 size={15} className="text-violet-500" />;
      case 'department': return <Target size={15} className="text-blue-500" />;
      case 'individual': return <User size={15} className="text-emerald-500" />;
      default: return <Target size={15} />;
    }
  };

  const getStatusColor = () => {
    switch (goal.status) {
      case 'achieved': return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'on_track': return 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'at_risk': return 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'behind': return 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800';
      default: return 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  return (
    <div
      onClick={onClick}
      className="bg-white dark:bg-[#131b2e] p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-blue-400 dark:hover:border-blue-600 transition-all relative group flex flex-col h-full justify-between cursor-pointer"
    >
      <div>
        <div className="flex justify-between items-start mb-3">
          <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-slate-50 dark:bg-slate-800/80 rounded-full border border-slate-200/60 dark:border-slate-700 w-fit">
            {getLevelIcon()}
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 capitalize">{goal.goal_level}</span>
          </div>
          <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor()} capitalize`}>
            {goal.status.replace('_', ' ')}
          </div>
        </div>

        <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
          {goal.title}
        </h3>
        {goal.description && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">{goal.description}</p>
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex justify-between items-center text-xs text-slate-500">
        <div className="flex gap-4">
          <div>
            <span className="block text-[10px] uppercase tracking-wider text-slate-400">Start</span>
            <span className="font-semibold text-slate-700 dark:text-slate-300">{goal.start_date ? new Date(goal.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase tracking-wider text-slate-400">Target</span>
            <span className="font-semibold text-slate-700 dark:text-slate-300">{goal.target_date ? new Date(goal.target_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}</span>
          </div>
        </div>
        <div className="text-blue-600 dark:text-blue-400 flex items-center text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity">
          <span>View</span>
          <ChevronRight size={14} />
        </div>
      </div>
    </div>
  );
}

function GoalDetailsModal({
  goal,
  allGoals,
  onSelectGoal,
  onClose,
}: {
  goal: any;
  allGoals: any[];
  onSelectGoal: (g: any) => void;
  onClose: () => void;
}) {
  const getLevelIcon = (levelStr: string) => {
    switch (levelStr) {
      case 'organization': return <Building2 size={15} className="text-violet-500" />;
      case 'department': return <Target size={15} className="text-blue-500" />;
      case 'individual': return <User size={15} className="text-emerald-500" />;
      default: return <Target size={15} />;
    }
  };

  const getStatusColor = (statusStr: string) => {
    switch (statusStr) {
      case 'achieved': return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'on_track': return 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'at_risk': return 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'behind': return 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800';
      default: return 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  // Find parental goal if this goal is aligned to a parent
  const parentGoal = goal.parent_goal_id
    ? allGoals.find((g: any) => g.id === goal.parent_goal_id)
    : null;

  // Find child goals (such as individual or department goals) that map to this goal as their parental goal
  const childGoals = allGoals.filter((g: any) => g.parent_goal_id === goal.id);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl max-w-xl w-full border border-slate-200/80 dark:border-slate-800 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 rounded-xl">
              <TargetIcon size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Goal Details</h2>
              <div className="flex items-center gap-2 mt-0.5">
                <div className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-50 dark:bg-slate-800 rounded-full border border-slate-200/60 dark:border-slate-700 w-fit">
                  {getLevelIcon(goal.goal_level)}
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 capitalize">{goal.goal_level}</span>
                </div>
                <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(goal.status)} capitalize`}>
                  {goal.status.replace('_', ' ')}
                </div>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Title */}
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
              Title
            </span>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
              {goal.title}
            </h3>
          </div>

          {/* Parental Goal (if this goal maps to a parent) */}
          {parentGoal && (
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 flex items-center gap-1.5">
                <GitFork size={13} className="text-blue-500" />
                Parental Goal
              </span>
              <div
                onClick={() => onSelectGoal(parentGoal)}
                className="p-3 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 rounded-xl hover:border-blue-300 dark:hover:border-blue-700 transition-colors cursor-pointer flex items-center justify-between group"
              >
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 px-2 py-0.5 bg-white dark:bg-slate-800 rounded-md border border-slate-200/60 dark:border-slate-700">
                    {getLevelIcon(parentGoal.goal_level)}
                    <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 capitalize">{parentGoal.goal_level}</span>
                  </div>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {parentGoal.title}
                  </span>
                </div>
                <ChevronRight size={14} className="text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
              </div>
            </div>
          )}

          {/* Child Goals (goals that map to this goal as their parental goal) */}
          {childGoals.length > 0 && (
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 flex items-center gap-1.5">
                <Layers size={13} className="text-emerald-500" />
                Aligned Goals ({childGoals.length})
              </span>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {childGoals.map((child: any) => (
                  <div
                    key={child.id}
                    onClick={() => onSelectGoal(child)}
                    className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 rounded-xl hover:border-emerald-400 dark:hover:border-emerald-600 transition-colors cursor-pointer flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0 mr-2">
                      <div className="flex items-center gap-1 px-2 py-0.5 bg-white dark:bg-slate-800 rounded-md border border-slate-200/60 dark:border-slate-700 shrink-0">
                        {getLevelIcon(child.goal_level)}
                        <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 capitalize">{child.goal_level}</span>
                      </div>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                        {child.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${getStatusColor(child.status)} capitalize`}>
                        {child.status.replace('_', ' ')}
                      </div>
                      <ChevronRight size={14} className="text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Requirements & Description */}
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
              Requirements & Details
            </span>
            <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/70 dark:border-slate-800 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {goal.description || 'No detailed description provided for this goal.'}
            </div>
          </div>

          {/* Target & Metric Info */}
          {(goal.target_value !== null && goal.target_value !== undefined) && (
            <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/70 dark:border-slate-800">
              <div>
                <span className="block text-[10px] uppercase font-bold text-slate-400 tracking-wider">Target Value</span>
                <span className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 block">
                  {goal.target_value} {goal.unit || ''}
                </span>
              </div>
              {goal.weight && (
                <div>
                  <span className="block text-[10px] uppercase font-bold text-slate-400 tracking-wider">Weight</span>
                  <span className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 block">
                    {goal.weight}%
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Timeline */}
          <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/70 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-lg">
                <Calendar size={16} />
              </div>
              <div>
                <span className="block text-[10px] uppercase font-bold text-slate-400 tracking-wider">Start Date</span>
                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {goal.start_date ? new Date(goal.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-lg">
                <Calendar size={16} />
              </div>
              <div>
                <span className="block text-[10px] uppercase font-bold text-slate-400 tracking-wider">Target Date</span>
                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {goal.target_date ? new Date(goal.target_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 flex justify-end bg-slate-50/50 dark:bg-slate-900/30">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function CreateGoalModal({ onClose }: { onClose: () => void }) {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { level, setLevel, goalType, setGoalType, formData, setFormData, resetForm } = useGoalFormStore();
  const orgId = user?.organization_id;

  // Fetch employees for owner selection
  const { data: employees = [] } = useQuery({
    queryKey: ['orgEmployees', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      const res = await orgApi.employees(orgId);
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: !!orgId,
  });

  // Ensure owner_id defaults to the current logged-in employee if empty
  useEffect(() => {
    if (!formData.owner_id && employees.length > 0 && user) {
      const currentEmp = employees.find(
        (emp: any) => emp.user_id === user.id || emp.email?.toLowerCase() === user.email?.toLowerCase()
      );
      if (currentEmp) {
        setFormData({ owner_id: currentEmp.id });
      }
    }
  }, [employees, user, formData.owner_id, setFormData]);

  // Fetch available goals that can serve as parental goals
  const { data: potentialParentGoals = [], isLoading: loadingParentGoals } = useQuery({
    queryKey: ['performance-goals', 'potential-parents'],
    queryFn: async () => {
      const res = await api.get('/performance/goals');
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  // Filter parental goals suitable for alignment:
  // For individual goals: organizational and departmental goals (or higher-level goals)
  // For department goals: organizational goals
  const eligibleParentGoals = potentialParentGoals.filter((g: any) => {
    if (level === 'individual') {
      return g.goal_level === 'organization' || g.goal_level === 'department';
    }
    if (level === 'department') {
      return g.goal_level === 'organization';
    }
    return false;
  });

  const createGoal = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post('/performance/goals', data);
      return res.data;
    },
    onSuccess: () => {
      toast.success('Goal created successfully');
      queryClient.invalidateQueries({ queryKey: ['performance-goals'] });
      resetForm();
      onClose();
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to create goal');
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: any = {
      title: formData.title,
      description: formData.description,
      goal_level: level,
      start_date: formData.start_date,
      target_date: formData.target_date,
      target_value: (goalType === 'quantitative' && formData.target_value) ? parseFloat(formData.target_value) : null,
      unit: goalType === 'quantitative' ? formData.unit : null,
      weight: parseFloat(formData.weight)
    };

    if (level === 'individual') {
      payload.owner_id = parseInt(formData.owner_id as string);
    } else if (level === 'department') {
      payload.department_id = parseInt(formData.department_id as string);
    }

    if (formData.parent_goal_id) {
      payload.parent_goal_id = parseInt(formData.parent_goal_id as string);
    }

    createGoal.mutate(payload);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col border border-slate-200/80 dark:border-slate-800">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/70 dark:bg-slate-900/50">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create New Goal</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1">
            ✕
          </button>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
          <form id="goal-form" onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Goal Level</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
              >
                <option value="organization">Organization Goal (Admins/HR)</option>
                <option value="department">Department Goal</option>
                <option value="individual">Individual Goal</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Goal Type</label>
              <select
                value={goalType}
                onChange={(e) => setGoalType(e.target.value)}
                className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
              >
                <option value="quantitative">Quantitative (Metrics-driven)</option>
                <option value="qualitative">Qualitative (Text-driven)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Title *</label>
              <input
                required
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
                placeholder="e.g., Increase Q3 Sales Revenue"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm min-h-[90px]"
                placeholder="Details about the goal..."
              />
            </div>

            {level === 'individual' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Owner *</label>
                <select
                  required
                  value={formData.owner_id}
                  onChange={(e) => setFormData({ ...formData, owner_id: e.target.value })}
                  className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm cursor-pointer"
                >
                  <option value="">Select Employee</option>
                  {employees.map((emp: any) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name || emp.name} {emp.designation ? `(${emp.designation})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {level === 'department' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Department ID *</label>
                <input
                  required
                  type="number"
                  value={formData.department_id}
                  onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
                  className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
                  placeholder="Department ID"
                />
              </div>
            )}

            {goalType === 'quantitative' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Target Value (Optional)</label>
                  <input
                    type="number"
                    value={formData.target_value}
                    onChange={(e) => setFormData({ ...formData, target_value: e.target.value })}
                    className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Unit</label>
                  <input
                    type="text"
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
                    placeholder="e.g., %, $, users"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Start Date *</label>
                <input
                  required
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Target Date *</label>
                <input
                  required
                  type="date"
                  value={formData.target_date}
                  onChange={(e) => setFormData({ ...formData, target_date: e.target.value })}
                  className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
                />
              </div>
            </div>

            {level !== 'organization' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Parental Goal (Optional)
                </label>
                <select
                  value={formData.parent_goal_id || ''}
                  onChange={(e) => setFormData({ ...formData, parent_goal_id: e.target.value })}
                  className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm cursor-pointer"
                >
                  <option value="">No Parental Goal (Direct Alignment)</option>
                  {eligibleParentGoals.map((parentGoal: any) => (
                    <option key={parentGoal.id} value={parentGoal.id}>
                      [{parentGoal.goal_level.toUpperCase()}] {parentGoal.title} (Target: {parentGoal.target_date ? new Date(parentGoal.target_date).toLocaleDateString() : 'N/A'})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  {level === 'individual'
                    ? 'Map this individual goal to a department or organizational goal.'
                    : 'Map this department goal to an overarching organization goal.'}
                </p>
              </div>
            )}
          </form>
        </div>

        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => {
              resetForm();
              onClose();
            }}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="goal-form"
            disabled={createGoal.isPending}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2 shadow-xs"
          >
            {createGoal.isPending ? <Loader2 size={16} className="animate-spin" /> : null}
            Create Goal
          </button>
        </div>
      </div>
    </div>
  );
}
