import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, CheckCircle2,
  ShieldAlert, ChevronDown, Eye, Folder, Bug
} from 'lucide-react';
import { cn } from '../../utils';
import { bugsService } from '../../services/bugsService';
import { projectApi, orgApi } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { Button, Skeleton } from '../../components/ui';
import RaiseBugModal from '../../features/bugs/RaiseBugModal';

export default function BugsPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const orgId = user?.organization_id;

  const [activeTab, setActiveTab] = useState<'defects' | 'tasks'>('tasks');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<number | undefined>(undefined);
  const [selectedProjectId, setSelectedProjectId] = useState<number | undefined>(undefined);
  const [selectedProjectName, setSelectedProjectName] = useState<string | undefined>(undefined);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', orgId],
    queryFn: async () => (await projectApi.list(orgId!)).data,
    enabled: !!orgId
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees', orgId],
    queryFn: async () => (await orgApi.employees(orgId!)).data,
    enabled: !!orgId
  });

  const { data: bugs = [], isLoading: isLoadingBugs } = useQuery({
    queryKey: ['bugs'],
    queryFn: () => bugsService.getBugs()
  });

  const { data: testableTasks = [], isLoading: isLoadingTasks } = useQuery({
    queryKey: ['testable-tasks'],
    queryFn: () => bugsService.getTestableTasks()
  });

  const isBugMatchingProject = (bug: any, pFilter: string) => {
    if (pFilter === 'all') return true;
    if (String(bug.project_id) === String(pFilter)) return true;
    if (bug.project?.id && String(bug.project.id) === String(pFilter)) return true;
    return false;
  };

  const isTaskMatchingProject = (task: any, pFilter: string) => {
    if (pFilter === 'all') return true;
    if (String(task.project_id) === String(pFilter)) return true;
    if (task.project?.id && String(task.project.id) === String(pFilter)) return true;
    return false;
  };

  // Dynamically filter bugs and tasks by the selected project for counts
  const projectFilteredBugs = useMemo(() => {
    return bugs.filter((b: any) => isBugMatchingProject(b, projectFilter));
  }, [bugs, projectFilter]);

  const projectFilteredTasks = useMemo(() => {
    return testableTasks.filter((t: any) => isTaskMatchingProject(t, projectFilter));
  }, [testableTasks, projectFilter]);

  // Calculate status counts for filter pills dynamically based on selected project
  const totalBugs = projectFilteredBugs.length;
  const openBugsCount = projectFilteredBugs.filter((b: any) => ['open', 'in_progress', 'reopened'].includes(b.status?.toLowerCase())).length;
  const deferredBugsCount = projectFilteredBugs.filter((b: any) => b.status?.toLowerCase() === 'deferred').length;
  const closedBugsCount = projectFilteredBugs.filter((b: any) => ['closed', 'qa_verified'].includes(b.status?.toLowerCase())).length;

  const getProjectName = (bugOrTask: any) => {
    if (bugOrTask.project_name) return bugOrTask.project_name;
    if (bugOrTask.project?.name) return bugOrTask.project.name;
    if (bugOrTask.project_id) {
      const p = projects.find((proj: any) => proj.id === bugOrTask.project_id);
      if (p?.name) return p.name;
    }
    return 'Fanam Care';
  };

  const getAssigneeInfo = (bug: any) => {
    let name = bug.assignee?.full_name || bug.assignee_name;
    let designation = bug.teams_involved || bug.assignee?.designation;

    if ((!name || name.startsWith('Emp #')) && bug.assignee_id && employees.length > 0) {
      const emp = employees.find((e: any) => e.id === bug.assignee_id || e.user_id === bug.assignee_id);
      if (emp) {
        name = emp.full_name || emp.user?.full_name || name;
        if (!designation || designation === 'Frontend') {
          designation = emp.designation || designation;
        }
      }
    }

    return {
      name: name || (bug.assignee_id ? `Emp #${bug.assignee_id}` : 'Unassigned'),
      designation: designation || 'Frontend',
    };
  };

  const filteredBugs = useMemo(() => {
    return bugs.filter((bug: any) => {
      const q = searchTerm.toLowerCase().trim();
      const projName = getProjectName(bug).toLowerCase();
      const assigneeInfo = getAssigneeInfo(bug);
      const matchesSearch = !q ||
        bug.title?.toLowerCase().includes(q) ||
        bug.bug_id?.toLowerCase().includes(q) ||
        bug.module?.toLowerCase().includes(q) ||
        bug.product_type?.toLowerCase().includes(q) ||
        assigneeInfo.name.toLowerCase().includes(q) ||
        (bug.assignee_id && `emp #${bug.assignee_id}`.toLowerCase().includes(q)) ||
        projName.includes(q);

      let matchesStatus = true;
      if (statusFilter === 'open') {
        matchesStatus = ['open', 'in_progress', 'reopened'].includes(bug.status?.toLowerCase());
      } else if (statusFilter === 'deferred') {
        matchesStatus = bug.status?.toLowerCase() === 'deferred';
      } else if (statusFilter === 'closed') {
        matchesStatus = ['closed', 'qa_verified'].includes(bug.status?.toLowerCase());
      }

      const matchesProject = isBugMatchingProject(bug, projectFilter);

      const matchesPriority =
        priorityFilter === 'all' || bug.priority?.toLowerCase() === priorityFilter.toLowerCase();

      return matchesSearch && matchesStatus && matchesProject && matchesPriority;
    });
  }, [bugs, searchTerm, statusFilter, projectFilter, priorityFilter, projects, employees]);

  const filteredTasks = useMemo(() => {
    return testableTasks.filter((task: any) => {
      const q = searchTerm.toLowerCase().trim();
      const projName = getProjectName(task).toLowerCase();
      const matchesSearch = !q ||
        task.title?.toLowerCase().includes(q) ||
        (task.project_task_number && String(task.project_task_number).includes(q)) ||
        projName.includes(q) ||
        task.assignee_name?.toLowerCase().includes(q);

      const matchesProject = isTaskMatchingProject(task, projectFilter);

      const matchesPriority =
        priorityFilter === 'all' || task.priority?.toLowerCase() === priorityFilter.toLowerCase();

      return matchesSearch && matchesProject && matchesPriority;
    });
  }, [testableTasks, searchTerm, projectFilter, priorityFilter, projects]);

  // Analytics for the cards based on selected project
  const activeCount = projectFilteredBugs.filter((b: any) => !['closed', 'qa_verified'].includes(b.status?.toLowerCase())).length;
  const criticalCount = projectFilteredBugs.filter((b: any) => b.priority?.toLowerCase() === 'critical' && !['closed', 'qa_verified'].includes(b.status?.toLowerCase())).length;
  const pendingQaCount = projectFilteredBugs.filter((b: any) => b.status?.toLowerCase() === 'qa_verified').length;

  const formatReportedDate = (dateStr?: string) => {
    if (!dateStr) return '24/09/2026';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return dateStr;
    }
  };

  const getStatusBadge = (status: string) => {
    const s = status?.toLowerCase();
    switch (s) {
      case 'open':
      case 'reopened':
        return {
          label: 'Open',
          className: 'bg-amber-50 text-amber-700 border-amber-200/90 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
        };
      case 'in_progress':
        return {
          label: 'In Progress',
          className: 'bg-blue-50 text-blue-700 border-blue-200/90 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
        };
      case 'deferred':
        return {
          label: 'Deferred',
          className: 'bg-purple-50 text-purple-700 border-purple-200/90 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800'
        };
      case 'closed':
      case 'qa_verified':
      default:
        return {
          label: 'Closed',
          className: 'bg-white text-slate-700 border-slate-200/90 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
        };
    }
  };

  const getPriorityBadge = (priority: string) => {
    const p = priority?.toLowerCase();
    switch (p) {
      case 'critical':
        return {
          label: 'Critical',
          className: 'bg-red-50 text-red-600 border-red-200/90 dark:bg-red-950/40 dark:text-red-400 dark:border-red-800'
        };
      case 'high':
        return {
          label: 'High',
          className: 'bg-orange-50 text-orange-600 border-orange-200/90 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-800'
        };
      case 'medium':
        return {
          label: 'Medium',
          className: 'bg-blue-50 text-blue-600 border-blue-200/90 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800'
        };
      case 'low':
      default:
        return {
          label: 'Low',
          className: 'bg-slate-50 text-slate-600 border-slate-200/90 dark:bg-slate-800/60 dark:text-slate-400 dark:border-slate-700'
        };
    }
  };

  const handleOpenModalForTask = (taskId: number, projectId: number, projectName: string) => {
    setSelectedTaskId(taskId);
    setSelectedProjectId(projectId);
    setSelectedProjectName(projectName);
    setIsModalOpen(true);
  };

  const handleOpenModal = () => {
    setSelectedTaskId(undefined);
    setSelectedProjectId(undefined);
    setSelectedProjectName(undefined);
    setIsModalOpen(true);
  };

  return (
    <div className="flex flex-col h-full bg-[#f8fafc] dark:bg-[#0b0f19]">
      <div className="px-6 md:px-8 py-8 max-w-[1440px] w-full mx-auto space-y-6 h-full flex flex-col">

        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 shrink-0">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-2.5 font-display">
              Quality Assurance Intelligence
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Centralized defect tracking, quality metrics, and resolution workflows across all active products. Monitor system stability and streamline engineering triage.
            </p>
          </div>

          <Button
            variant="primary"
            onClick={handleOpenModal}
            className="flex items-center gap-2 px-5 py-2.5 whitespace-nowrap shadow-sm rounded-xl active:scale-[0.98] transition-all"
          >
            <Plus size={18} />
            <span className="font-semibold">Raise issue</span>
          </Button>
        </div>

        {/* Intelligence Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 shrink-0">
          {/* Card 1: Active Defects */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'open' ? 'all' : 'open')}
            className={cn(
              "bg-white dark:bg-[#131b2e] border rounded-xl p-3.5 sm:p-4 shadow-xs hover:shadow-sm transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer group",
              statusFilter === 'open'
                ? "border-blue-500 ring-2 ring-blue-500/20 shadow-xs"
                : "border-slate-200/90 dark:border-slate-800/90 hover:border-blue-300 dark:hover:border-blue-700"
            )}
            title="Click to filter by open/active defects"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                Active Defects
              </span>
              <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 shadow-2xs group-hover:scale-105 transition-transform">
                <Bug size={14} />
              </div>
            </div>

            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight my-1 tabular-nums">
              {activeCount}
            </div>

            <div>
              <span className="inline-flex items-center text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-900/50 px-2 py-0.5 rounded-full">
                Total unresolved
              </span>
            </div>
          </div>

          {/* Card 2: Critical Priority */}
          <div
            onClick={() => setPriorityFilter(priorityFilter === 'critical' ? 'all' : 'critical')}
            className={cn(
              "bg-white dark:bg-[#131b2e] border rounded-xl p-3.5 sm:p-4 shadow-xs hover:shadow-sm transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer group",
              priorityFilter === 'critical'
                ? "border-rose-500 ring-2 ring-rose-500/20 shadow-xs"
                : "border-slate-200/90 dark:border-slate-800/90 hover:border-rose-300 dark:hover:border-rose-700"
            )}
            title="Click to filter by critical priority defects"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                Critical Priority
              </span>
              <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 shadow-2xs group-hover:scale-105 transition-transform">
                <ShieldAlert size={14} />
              </div>
            </div>

            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight my-1 tabular-nums">
              {criticalCount}
            </div>

            <div>
              {criticalCount > 0 ? (
                <span className="inline-flex items-center text-[10px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200/60 dark:border-rose-900/50 px-2 py-0.5 rounded-full">
                  Requires triage
                </span>
              ) : (
                <span className="inline-flex items-center text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-900/50 px-2 py-0.5 rounded-full">
                  Zero blockers
                </span>
              )}
            </div>
          </div>

          {/* Card 3: QA Verified */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'closed' ? 'all' : 'closed')}
            className={cn(
              "bg-white dark:bg-[#131b2e] border rounded-xl p-3.5 sm:p-4 shadow-xs hover:shadow-sm transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer group",
              statusFilter === 'closed'
                ? "border-purple-500 ring-2 ring-purple-500/20 shadow-xs"
                : "border-slate-200/90 dark:border-slate-800/90 hover:border-purple-300 dark:hover:border-purple-700"
            )}
            title="Click to filter by verified/closed defects"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                QA Verified
              </span>
              <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 shadow-2xs group-hover:scale-105 transition-transform">
                <CheckCircle2 size={14} />
              </div>
            </div>

            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight my-1 tabular-nums">
              {pendingQaCount}
            </div>

            <div>
              <span className="inline-flex items-center text-[10px] font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-900/50 px-2 py-0.5 rounded-full">
                Ready for release
              </span>
            </div>
          </div>
        </div>

        {/* Elevated Design Card Container (Matches Mockup Image 2) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden flex flex-col flex-1 min-h-[520px]">
          
          {/* Card Top Controls Section */}
          <div className="p-5 md:p-6 pb-4 space-y-4">
            {/* Row 1: Segmented Tabs & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {/* Segmented Toggle Tabs */}
              <div className="inline-flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('tasks')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                    activeTab === 'tasks'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Testable Tasks</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                    activeTab === 'tasks'
                      ? 'bg-slate-100 dark:bg-slate-600 text-slate-700 dark:text-slate-200'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}>
                    {projectFilteredTasks.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('defects')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                    activeTab === 'defects'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Reported Q/A</span>
                  <span className="bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400 px-2 py-0.5 rounded-full text-xs font-bold tabular-nums">
                    {projectFilteredBugs.length}
                  </span>
                </button>
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-80 md:w-96">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search title, ID, module, assignee..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                />
              </div>
            </div>

            {/* Row 2: Status Pills on Left & Project/Priority Dropdowns on Right */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              {/* Status Filter Pills (for Reported Q/A) */}
              {activeTab === 'defects' ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all duration-150 cursor-pointer shadow-xs ${
                      statusFilter === 'all'
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:text-white dark:border-blue-500'
                        : 'bg-slate-100 text-slate-700 border-transparent hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    All ({totalBugs})
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusFilter(statusFilter === 'open' ? 'all' : 'open')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 cursor-pointer ${
                      statusFilter === 'open'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-amber-50 text-amber-800 border-amber-200/80 hover:bg-amber-100/70 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                    }`}
                  >
                    Open ({openBugsCount})
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusFilter(statusFilter === 'deferred' ? 'all' : 'deferred')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 cursor-pointer ${
                      statusFilter === 'deferred'
                        ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                        : 'bg-purple-50 text-purple-700 border-purple-200/80 hover:bg-purple-100/70 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800'
                    }`}
                  >
                    Deferred ({deferredBugsCount})
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusFilter(statusFilter === 'closed' ? 'all' : 'closed')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 cursor-pointer ${
                      statusFilter === 'closed'
                        ? 'bg-slate-700 text-white border-slate-700 shadow-xs'
                        : 'bg-slate-100 text-slate-700 border-slate-200/80 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Closed ({closedBugsCount})
                  </button>
                </div>
              ) : (
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Ready to test development tasks
                </div>
              )}

              {/* Right Dropdown Filters */}
              <div className="flex items-center gap-3">
                {/* Project Filter */}
                <div className="relative">
                  <select
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    className="appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full pl-4 pr-8 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs cursor-pointer"
                  >
                    <option value="all">All Projects</option>
                    {projects.map((p: any) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                </div>

                {/* Priority Filter */}
                <div className="relative">
                  <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    className="appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full pl-4 pr-8 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs cursor-pointer"
                  >
                    <option value="all">All Priorities</option>
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                  <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>

          {/* Table Content Section */}
          <div className="flex-1 overflow-auto custom-scrollbar border-t border-slate-100 dark:border-slate-800">
            {activeTab === 'defects' ? (
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="sticky top-0 z-10 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
                  <tr>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Q/A Ticket</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Project</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Assignee</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Dev Status</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">QA Status</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Priority</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Timeline</th>
                    <th className="px-6 py-3.5 text-right text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {isLoadingBugs ? (
                    [1, 2, 3, 4, 5, 6].map(i => (
                      <tr key={i} className="border-b border-slate-100 dark:border-slate-800 animate-pulse">
                        <td className="px-6 py-4 space-y-2">
                          <div className="flex gap-2">
                            <Skeleton className="h-4 w-20 rounded-md" />
                            <Skeleton className="h-4 w-24 rounded-md" />
                            <Skeleton className="h-4 w-28 rounded-md" />
                          </div>
                          <Skeleton className="h-4 w-72 rounded" />
                        </td>
                        <td className="px-6 py-4"><Skeleton className="h-6 w-24 rounded-md" /></td>
                        <td className="px-6 py-4 space-y-1">
                          <Skeleton className="h-4 w-20 rounded" />
                          <Skeleton className="h-3 w-16 rounded" />
                        </td>
                        <td className="px-6 py-4"><Skeleton className="h-5 w-16 rounded-full" /></td>
                        <td className="px-6 py-4"><Skeleton className="h-5 w-16 rounded-full" /></td>
                        <td className="px-6 py-4"><Skeleton className="h-4 w-28 rounded" /></td>
                        <td className="px-6 py-4 text-right"><Skeleton className="h-7 w-24 rounded-full ml-auto" /></td>
                      </tr>
                    ))
                  ) : filteredBugs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-24 text-center">
                        <div className="flex flex-col items-center justify-center text-slate-400">
                          <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4 border border-slate-100 dark:border-slate-700">
                            <CheckCircle2 className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                          </div>
                          <p className="text-base font-semibold text-slate-700 dark:text-slate-300">No defects found</p>
                          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Adjust your filters or search criteria to find specific records.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredBugs.map((bug: any) => {
                      const statusBadge = getStatusBadge(bug.status);
                      const devStatusBadge = getStatusBadge(bug.developer_status || 'open');
                      const priorityBadge = getPriorityBadge(bug.priority);
                      const projectName = getProjectName(bug);
                      const assigneeInfo = getAssigneeInfo(bug);

                      return (
                        <tr
                          key={bug.id}
                          onClick={() => navigate(`/bugs/${bug.id}`)}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition-colors group"
                        >
                          {/* Q/A TICKET */}
                          <td className="px-6 py-4 min-w-[340px] max-w-md">
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-2 py-0.5 rounded-md">
                                  {bug.bug_id}
                                </span>
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 px-2 py-0.5 rounded-md">
                                  {bug.product_type || (bug.environment ? `${bug.environment} Application` : 'Mobile Application')}
                                </span>
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 px-2 py-0.5 rounded-md truncate max-w-[200px]">
                                  {bug.module || 'Fanam- care Mobile app'}
                                </span>
                              </div>
                              <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-1">
                                {bug.title}
                              </p>
                            </div>
                          </td>

                          {/* PROJECT */}
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
                              <Folder size={12} className="text-slate-400" />
                              <span>{projectName}</span>
                            </div>
                          </td>

                          {/* ASSIGNEE */}
                          <td className="px-6 py-4 whitespace-nowrap">
                            {assigneeInfo.name !== 'Unassigned' ? (
                              <div className="flex flex-col">
                                <span className="font-bold text-xs text-slate-800 dark:text-slate-100">
                                  {assigneeInfo.name}
                                </span>
                                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-normal">
                                  {assigneeInfo.designation}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 dark:text-slate-500 italic">Unassigned</span>
                            )}
                          </td>

                          {/* DEV STATUS */}
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`inline-flex items-center px-3.5 py-0.5 rounded-full text-xs font-medium border capitalize ${devStatusBadge.className}`}>
                              {devStatusBadge.label}
                            </span>
                          </td>

                          {/* QA STATUS */}
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`inline-flex items-center px-3.5 py-0.5 rounded-full text-xs font-medium border capitalize ${statusBadge.className}`}>
                              {statusBadge.label}
                            </span>
                          </td>

                          {/* PRIORITY */}
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`inline-flex items-center px-3.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${priorityBadge.className}`}>
                              {priorityBadge.label}
                            </span>
                          </td>

                          {/* TIMELINE */}
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              Reported: {formatReportedDate(bug.created_at)}
                            </span>
                          </td>

                          {/* ACTION */}
                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/bugs/${bug.id}`);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200/80 dark:border-blue-800/80 transition-colors shadow-2xs active:scale-95 cursor-pointer"
                            >
                              <Eye size={13} />
                              <span>View Issue</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="sticky top-0 z-10 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
                  <tr>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Task Details</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Project</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Developer</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Timeline</th>
                    <th className="px-6 py-3.5 text-right text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {isLoadingTasks ? (
                    [1, 2, 3, 4, 5, 6].map(i => (
                      <tr key={i} className="border-b border-slate-100 dark:border-slate-800 animate-pulse">
                        <td className="px-6 py-4 space-y-1.5">
                          <Skeleton className="h-4 w-72 rounded" />
                          <Skeleton className="h-3 w-24 rounded" />
                        </td>
                        <td className="px-6 py-4"><Skeleton className="h-6 w-24 rounded-md" /></td>
                        <td className="px-6 py-4 space-y-1">
                          <Skeleton className="h-4 w-24 rounded" />
                          <Skeleton className="h-3 w-16 rounded" />
                        </td>
                        <td className="px-6 py-4"><Skeleton className="h-5 w-20 rounded-full" /></td>
                        <td className="px-6 py-4"><Skeleton className="h-4 w-28 rounded" /></td>
                        <td className="px-6 py-4 text-right"><Skeleton className="h-7 w-20 rounded-full ml-auto" /></td>
                      </tr>
                    ))
                  ) : filteredTasks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-24 text-center">
                        <div className="flex flex-col items-center justify-center text-slate-400">
                          <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4 border border-slate-100 dark:border-slate-700">
                            <CheckCircle2 className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                          </div>
                          <p className="text-base font-semibold text-slate-700 dark:text-slate-300">No tasks pending Q/A</p>
                          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Check back later when developers move tasks to Q/A Analysis.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredTasks.map((task: any) => {
                      const projectName = getProjectName(task);
                      const assigneeDisplay = task.assignee_name || (task.assignees && task.assignees[0]?.full_name) || 'Unassigned';

                      return (
                        <tr key={task.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group">
                          <td className="px-6 py-4 min-w-[340px] max-w-md">
                            <div className="flex flex-col gap-1.5">
                              {task.project_task_number && (
                                <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-2 py-0.5 rounded-md w-fit">
                                  #{task.project_task_number}
                                </span>
                              )}
                              <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-1">
                                {task.title}
                              </p>
                            </div>
                          </td>

                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
                              <Folder size={12} className="text-slate-400" />
                              <span>{projectName}</span>
                            </div>
                          </td>

                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex flex-col">
                              <span className="font-bold text-xs text-slate-800 dark:text-slate-100">
                                {assigneeDisplay}
                              </span>
                              <span className="text-[11px] text-slate-400 dark:text-slate-500 font-normal">
                                {task.assignees && task.assignees[0]?.department_name ? task.assignees[0].department_name : 'Engineering'}
                              </span>
                            </div>
                          </td>

                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="inline-flex items-center px-3.5 py-0.5 rounded-full text-xs font-medium border bg-blue-50 text-blue-700 border-blue-200/90 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800">
                              Ready for QA
                            </span>
                          </td>

                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              Due: {formatReportedDate(task.due_date || task.created_at)}
                            </span>
                          </td>

                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            <button
                              type="button"
                              onClick={() => handleOpenModalForTask(task.id, task.project_id, projectName)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200/80 dark:border-blue-800/80 transition-colors shadow-2xs active:scale-95 cursor-pointer"
                            >
                              <Plus size={13} />
                              <span>Log Bug</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>

      </div>

      {/* Dynamic Modal */}
      {isModalOpen && (
        <RaiseBugModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          taskId={selectedTaskId}
          projectId={selectedProjectId}
          projectName={selectedProjectName}
        />
      )}
    </div>
  );
}
