import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { learningApi, resolveFileUrl } from '../../services/learningApi';
import { BookOpen, FileText, Plus, Users, Award, BarChart3, CheckCircle2, Trash2, X, ExternalLink, Download, FolderOpen, ChevronDown, Edit2 } from 'lucide-react';
import type { InternLearningLog } from '../../types';
import { useAuthStore } from '../../stores/authStore';

export default function InternLearningTrackerPage() {
  const qc = useQueryClient();

  const [searchQuery, setSearchQuery] = useState('');
  const [internFilter, setInternFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [isAddTaskModalOpen, setIsAddTaskModalOpen] = useState(false);

  // Context Menu & Edit/Delete Modals
  const [contextMenu, setContextMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    log: InternLearningLog | null;
  }>({
    visible: false,
    x: 0,
    y: 0,
    log: null,
  });

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<InternLearningLog | null>(null);
  const [editFormData, setEditFormData] = useState<any>({
    task_name: '',
    description: '',
    team_involved: '',
    start_date: '',
    completion_date: '',
    status: 'To Do',
    completion_percentage: 0,
  });

  const [logToDelete, setLogToDelete] = useState<InternLearningLog | null>(null);

  
  const { data: logsData, isLoading: logsLoading } = useQuery({
    queryKey: ['learningLogs'],
    queryFn: async () => (await learningApi.getLogs()).data,
  });

  const { data: materialsData } = useQuery({
    queryKey: ['learningMaterials'],
    queryFn: async () => (await learningApi.getMaterials()).data,
  });

  const createLogMutation = useMutation({
    mutationFn: (data: any) => learningApi.createLog(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learningLogs'] });
      setNewRow({
        intern_name: '',
        task_name: '',
        project_name: '',
        team_involved: '',
        description: '',
        start_date: '',
        completion_date: '',
        status: 'To Do',
        completion_percentage: 0
      });
    }
  });

  const updateLogMutation = useMutation({
    mutationFn: ({ id, updates }: { id: number, updates: any }) => learningApi.updateLog(id, updates),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learningLogs'] });
    }
  });

  const deleteLogMutation = useMutation({
    mutationFn: (id: number) => learningApi.deleteLog(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learningLogs'] });
    }
  });

  const logs: InternLearningLog[] = logsData || [];

  const { user } = useAuthStore();
  const roleName = ((user?.role as string) || '').toLowerCase();
  const isManagerOrAdmin = Boolean(
    user && ['admin', 'super_admin', 'manager', 'team_lead', 'hr'].includes(roleName)
  );
  const isIntern = Boolean(
    user && !isManagerOrAdmin && (
      roleName === 'intern' ||
      roleName === 'employee' ||
      Boolean(user.employee_type && user.employee_type.toLowerCase().includes('intern')) ||
      Boolean(user.designation && user.designation.toLowerCase().includes('intern')) ||
      user.is_intern === true
    )
  );

  const canAdd = isIntern; // ONLY interns can add learning tasks! Admins and managers have view-only access.
  const canEdit = isIntern; // ONLY interns can edit their learning status/completion! Admins and managers have view-only access.
  const canManageMaterials = isManagerOrAdmin;

  // Helper: Format date range and duration
  const formatDateRange = (startDateStr?: string | null, endDateStr?: string | null) => {
    if (!startDateStr && !endDateStr) return { range: '—', duration: '' };

    const parse = (dStr: string) => {
      const parts = dStr.split(/[-/T\s]/);
      if (parts.length >= 3) {
        if (parts[0].length === 4) {
          return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        }
        if (parts[2].length === 4) {
          return new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
        }
      }
      const d = new Date(dStr);
      return isNaN(d.getTime()) ? null : d;
    };

    const s = startDateStr ? parse(startDateStr) : null;
    const e = endDateStr ? parse(endDateStr) : null;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    if (s && e) {
      const sDay = s.getDate();
      const sMonth = months[s.getMonth()];
      const sYear = s.getFullYear();

      const eDay = e.getDate();
      const eMonth = months[e.getMonth()];
      const eYear = e.getFullYear();

      const diffDays = Math.max(1, Math.round(Math.abs(e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
      const durationStr = `${diffDays} ${diffDays === 1 ? 'day' : 'days'}`;

      if (s.toDateString() === e.toDateString()) {
        return { range: `${sDay} ${sMonth} ${sYear}`, duration: durationStr };
      }
      if (sMonth === eMonth && sYear === eYear) {
        return { range: `${sDay} ${sMonth} – ${eDay} ${eMonth} ${eYear}`, duration: durationStr };
      }
      if (sYear === eYear) {
        return { range: `${sDay} ${sMonth} – ${eDay} ${eMonth} ${eYear}`, duration: durationStr };
      }
      return { range: `${sDay} ${sMonth} ${sYear} – ${eDay} ${eMonth} ${eYear}`, duration: durationStr };
    }

    if (s) {
      const sDay = s.getDate();
      const sMonth = months[s.getMonth()];
      const sYear = s.getFullYear();
      return { range: `${sDay} ${sMonth} ${sYear}`, duration: '1 day' };
    }

    if (e) {
      const eDay = e.getDate();
      const eMonth = months[e.getMonth()];
      const eYear = e.getFullYear();
      return { range: `${eDay} ${eMonth} ${eYear}`, duration: '' };
    }

    return { range: startDateStr || endDateStr || '—', duration: '' };
  };

  const formatStartEndDates = (startDateStr?: string | null, endDateStr?: string | null) => {
    if (!startDateStr && !endDateStr) return '—';

    const formatDateStr = (dStr: string) => {
      const parts = dStr.split(/[-/T\s]/);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      if (parts.length >= 3) {
        if (parts[0].length === 4) {
          const year = parts[0];
          const monthIdx = parseInt(parts[1], 10) - 1;
          const day = parseInt(parts[2], 10);
          return `${day} ${months[monthIdx] || parts[1]} ${year}`;
        }
        if (parts[2].length === 4) {
          const year = parts[2];
          const monthIdx = parseInt(parts[1], 10) - 1;
          const day = parseInt(parts[0], 10);
          return `${day} ${months[monthIdx] || parts[1]} ${year}`;
        }
      }
      const d = new Date(dStr);
      if (isNaN(d.getTime())) return dStr;
      return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
    };

    const s = startDateStr ? formatDateStr(startDateStr) : null;
    const e = endDateStr ? formatDateStr(endDateStr) : s;

    if (s && e) {
      return `${s} – ${e}`;
    }
    return s || e || '—';
  };

  const getTaskDisplay = (log: InternLearningLog) => {
    if (log.description && (log.task_name?.toLowerCase() === 'learning' || !log.task_name)) {
      return {
        title: log.description,
        subtitle: log.task_name || log.project_name || 'Learning'
      };
    }
    return {
      title: log.task_name || log.description || 'Task',
      subtitle: log.project_name || log.description || 'Learning'
    };
  };

  const getAvatarInfo = (name?: string | null) => {
    if (!name) return { initials: '?', bg: 'bg-[#854d0e]' };
    const parts = name.trim().split(/\s+/);
    let initials = parts[0][0].toUpperCase();
    if (parts.length > 1) {
      initials += parts[parts.length - 1][0].toUpperCase();
    }
    const palettes = [
      'bg-[#7f1d1d]',
      'bg-[#881337]',
      'bg-[#854d0e]',
      'bg-[#7c2d12]',
      'bg-[#1e3a8a]',
      'bg-[#14532d]',
      'bg-[#581c87]',
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const bg = palettes[Math.abs(hash) % palettes.length];
    return { initials, bg };
  };

  const uniqueInternNames = Array.from(new Set(logs.map(l => l.intern_name).filter(Boolean))) as string[];
  const uniqueTeams = Array.from(new Set(logs.map(l => l.team_involved).filter(Boolean))) as string[];

  const filteredAndSortedLogs = logs
    .filter(l => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchesIntern = (l.intern_name || '').toLowerCase().includes(q);
        const matchesTask = (l.task_name || '').toLowerCase().includes(q);
        const matchesDesc = (l.description || '').toLowerCase().includes(q);
        const matchesTeam = (l.team_involved || '').toLowerCase().includes(q);
        if (!matchesIntern && !matchesTask && !matchesDesc && !matchesTeam) return false;
      }
      if (internFilter && l.intern_name !== internFilter) return false;
      if (teamFilter && l.team_involved !== teamFilter) return false;
      if (statusFilter && (l.status || '').toLowerCase() !== statusFilter.toLowerCase()) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortOrder === 'newest') {
        const dA = a.start_date ? new Date(a.start_date).getTime() : 0;
        const dB = b.start_date ? new Date(b.start_date).getTime() : 0;
        return dB - dA;
      }
      if (sortOrder === 'oldest') {
        const dA = a.start_date ? new Date(a.start_date).getTime() : Infinity;
        const dB = b.start_date ? new Date(b.start_date).getTime() : Infinity;
        return dA - dB;
      }
      if (sortOrder === 'highest') {
        return (b.completion_percentage || 0) - (a.completion_percentage || 0);
      }
      if (sortOrder === 'lowest') {
        return (a.completion_percentage || 0) - (b.completion_percentage || 0);
      }
      if (sortOrder === 'name') {
        return (a.task_name || '').localeCompare(b.task_name || '');
      }
      return 0;
    });

  // KPI Calculations
  const uniqueInterns = new Set(logs.map(l => l.intern_id).filter(Boolean));
  const totalInterns = uniqueInterns.size;
  
  let totalTasks = 0;
  let completedTasks = 0;
  let pendingTasks = 0;
  let sumCompletion = 0;
  
  const statusCounts: Record<string, number> = { 'To Do': 0, 'In Progress': 0, 'Completed': 0 };
  const teamStats: Record<string, {total: number, count: number}> = {};
  const internProgress: Record<number, {total: number, sum: number}> = {};
  
  logs.forEach(log => {
    totalTasks++;
    sumCompletion += (log.completion_percentage || 0);
    if (log.status === 'Completed') completedTasks++;
    else pendingTasks++;
    
    if (log.status in statusCounts) {
       statusCounts[log.status]++;
    }
    
    const team = log.team_involved || 'Other';
    if (!teamStats[team]) teamStats[team] = { total: 0, count: 0 };
    teamStats[team].total += (log.completion_percentage || 0);
    teamStats[team].count++;
    
    if (log.intern_id) {
       if (!internProgress[log.intern_id]) internProgress[log.intern_id] = { total: 0, sum: 0 };
       internProgress[log.intern_id].sum += (log.completion_percentage || 0);
       internProgress[log.intern_id].total++;
    }
  });

  const overallCompletion = totalTasks > 0 ? Math.round(sumCompletion / totalTasks) : 0;

  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState(false);
  const [isDocViewerOpen, setIsDocViewerOpen] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<any>(null);
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialFile, setMaterialFile] = useState<File | null>(null);

  const { data: internsData } = useQuery({
    queryKey: ['learningInterns'],
    queryFn: async () => (await learningApi.getLearningInterns()).data,
  });
  const internsList = internsData || [];

  const uploadMaterialMutation = useMutation({
    mutationFn: (formData: FormData) => learningApi.createMaterial(formData),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learningMaterials'] });
      setIsMaterialModalOpen(false);
      setMaterialTitle('');
      setMaterialFile(null);
    }
  });

  const deleteMaterialMutation = useMutation({
    mutationFn: (id: number) => learningApi.deleteMaterial(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['learningMaterials'] })
  });

  const handleUploadMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!materialTitle) return;
    const formData = new FormData();
    formData.append('title', materialTitle);
    if (materialFile) formData.append('file', materialFile);
    uploadMaterialMutation.mutate(formData);
  };

  const materials = materialsData || [];
  const currentDoc = selectedMaterial || (materials.length > 0 ? materials[0] : null);

  const [newRow, setNewRow] = useState<any>({
    intern_name: '',
    task_name: '',
    project_name: '',
    team_involved: '',
    description: '',
    start_date: '',
    completion_date: '',
    status: 'To Do',
    completion_percentage: 0
  });

  const handleUpdate = (id: number, field: string, value: any) => {
    updateLogMutation.mutate({ id, updates: { [field]: value } });
  };

  useEffect(() => {
    const handleClickOutside = () => {
      if (contextMenu.visible) {
        setContextMenu((prev) => ({ ...prev, visible: false }));
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu((prev) => ({ ...prev, visible: false }));
      }
    };
    window.addEventListener('click', handleClickOutside);
    window.addEventListener('scroll', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleClickOutside);
      window.removeEventListener('scroll', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenu.visible]);

  const handleContextMenu = (e: React.MouseEvent, log: InternLearningLog) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      visible: true,
      x: Math.min(e.clientX, window.innerWidth - 180),
      y: Math.min(e.clientY, window.innerHeight - 120),
      log,
    });
  };

  const handleOpenEdit = (log: InternLearningLog) => {
    setEditingLog(log);
    setEditFormData({
      task_name: log.task_name || 'Learning',
      description: log.description || '',
      team_involved: log.team_involved || '',
      start_date: log.start_date || '',
      completion_date: log.completion_date || '',
      status: log.status || 'To Do',
      completion_percentage: log.completion_percentage ?? 0,
    });
    setIsEditModalOpen(true);
    setContextMenu((prev) => ({ ...prev, visible: false }));
  };

  const handleSaveEdit = () => {
    if (!editingLog) return;
    updateLogMutation.mutate({
      id: editingLog.id,
      updates: editFormData,
    });
    setIsEditModalOpen(false);
    setEditingLog(null);
  };

  const handleOpenDelete = (log: InternLearningLog) => {
    setLogToDelete(log);
    setContextMenu((prev) => ({ ...prev, visible: false }));
  };

  const handleAddRow = () => {
    if (!newRow.task_name) {
      alert("Task Name is required!");
      return;
    }
    const selectedIntern = internsList.find((i: any) => i.full_name === newRow.intern_name || (i.user && i.user.full_name === newRow.intern_name));
    
    createLogMutation.mutate({
      intern_id: selectedIntern ? selectedIntern.id : undefined,
      task_name: newRow.task_name,
      project_name: newRow.project_name || null,
      team_involved: newRow.team_involved || null,
      description: newRow.description || null,
      start_date: newRow.start_date || null,
      completion_date: newRow.completion_date || null,
      status: newRow.status,
      completion_percentage: Number(newRow.completion_percentage) || 0
    });
  };

  return (
    <div className="p-8 space-y-6 bg-slate-50 dark:bg-[#0b0f19] min-h-screen">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Intern Activity Tracker</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            {isManagerOrAdmin
              ? 'Supervisor overview for monitoring intern learning and progress.'
              : 'Log and track your daily learning activities and completion.'}
          </p>
        </div>

        {/* Top Right Corner: Reference Materials & Documents Popup */}
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={() => {
              if (materials.length > 0 && !selectedMaterial) {
                setSelectedMaterial(materials[0]);
              }
              setIsDocViewerOpen(true);
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-[#131b2e] hover:bg-blue-50/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-500/50 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 rounded-xl shadow-xs text-sm font-semibold transition-all cursor-pointer group"
            title="View reference materials and plans"
          >
            <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/60 flex items-center justify-center text-blue-600 dark:text-blue-400 transition-colors">
              <FileText size={16} />
            </div>
            <span>Reference Materials</span>
            {materials.length > 0 ? (
              <span className="px-2 py-0.5 text-xs font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 rounded-full">
                {materials.length}
              </span>
            ) : (
              <span className="px-1.5 py-0.5 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded">
                0
              </span>
            )}
          </button>

          {canManageMaterials && (
            <button
              onClick={() => setIsMaterialModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs text-sm font-semibold transition-all cursor-pointer"
            >
              <Plus size={16} />
              <span className="hidden md:inline">Upload</span>
            </button>
          )}
        </div>
      </div>

      
      {isManagerOrAdmin && (
        <div className="flex flex-wrap items-center gap-4 mb-6">
          <div className="w-56 bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs shrink-0">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              Learning Interns
            </span>
            <span className="text-2xl font-bold text-slate-800 dark:text-white">
              {totalInterns}
            </span>
          </div>

          <div className="w-56 bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs shrink-0">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              Total Tasks
            </span>
            <span className="text-2xl font-bold text-slate-800 dark:text-white">
              {totalTasks}
            </span>
          </div>

          <div className="w-56 bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs shrink-0">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              Overall Progress
            </span>
            <span className="text-2xl font-bold text-slate-800 dark:text-white">
              {overallCompletion}%
            </span>
          </div>

          <div className="w-56 bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs shrink-0">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              Completed / Total
            </span>
            <span className="text-2xl font-bold text-slate-800 dark:text-white">
              {completedTasks}{' '}
              <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/ {totalTasks}</span>
            </span>
          </div>
        </div>
      )}

      {/* Intern Personal Overview */}
      {isIntern && (
        <div className="flex flex-wrap items-center gap-4 mb-6">
          <div className="w-56 bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs shrink-0">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              My Learning Tasks
            </span>
            <span className="text-2xl font-bold text-slate-800 dark:text-white">
              {filteredAndSortedLogs.length}
            </span>
          </div>

          <div className="w-56 bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs shrink-0">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              Average Completion
            </span>
            <span className="text-2xl font-bold text-slate-800 dark:text-white">
              {filteredAndSortedLogs.length > 0
                ? Math.round(
                    filteredAndSortedLogs.reduce((acc, l) => acc + (l.completion_percentage || 0), 0) /
                      filteredAndSortedLogs.length
                  )
                : 0}
              %
            </span>
          </div>

          <div className="w-56 bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs shrink-0">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              Completed / Total
            </span>
            <span className="text-2xl font-bold text-slate-800 dark:text-white">
              {filteredAndSortedLogs.filter((l) => (l.status || '').toLowerCase() === 'completed').length}{' '}
              <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/ {filteredAndSortedLogs.length}</span>
            </span>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-[#131b2e] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {/* Filter & Sort Toolbar */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            {/* Search Input */}
            <div className="relative min-w-[220px] max-w-xs flex-1 sm:flex-initial">
              <input
                type="text"
                placeholder={isManagerOrAdmin ? "Search intern or task" : "Search my learning tasks"}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 placeholder-slate-400 text-sm rounded-xl px-4 py-2 outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-all"
              />
            </div>

            {/* All interns Dropdown - Only for Managers/Admins monitoring all interns */}
            {isManagerOrAdmin && (
              <div className="relative">
                <select
                  value={internFilter}
                  onChange={(e) => setInternFilter(e.target.value)}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 text-sm font-normal rounded-xl px-4 py-2 pr-9 appearance-none cursor-pointer outline-none hover:border-slate-300 dark:hover:border-slate-600 transition-all"
                >
                  <option value="">All interns</option>
                  {uniqueInternNames.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 pointer-events-none" />
              </div>
            )}

            {/* All teams Dropdown - Only for Managers/Admins */}
            {isManagerOrAdmin && (
              <div className="relative">
                <select
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 text-sm font-normal rounded-xl px-4 py-2 pr-9 appearance-none cursor-pointer outline-none hover:border-slate-300 dark:hover:border-slate-600 transition-all"
                >
                  <option value="">All teams</option>
                  {uniqueTeams.map((team) => (
                    <option key={team} value={team}>{team}</option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 pointer-events-none" />
              </div>
            )}

            {/* All status Dropdown */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 text-sm font-normal rounded-xl px-4 py-2 pr-9 appearance-none cursor-pointer outline-none hover:border-slate-300 dark:hover:border-slate-600 transition-all"
              >
                <option value="">All status</option>
                <option value="Completed">Completed</option>
                <option value="In Progress">In Progress</option>
                <option value="To Do">To Do</option>
              </select>
              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 pointer-events-none" />
            </div>

            {/* Sort Order Dropdown */}
            <div className="relative">
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 text-sm font-normal rounded-xl px-4 py-2 pr-9 appearance-none cursor-pointer outline-none hover:border-slate-300 dark:hover:border-slate-600 transition-all"
              >
                <option value="newest">Newest start date</option>
                <option value="oldest">Oldest start date</option>
                <option value="highest">Highest completion</option>
                <option value="lowest">Lowest completion</option>
                <option value="name">Task name A-Z</option>
              </select>
              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Add Learning Button: ONLY for interns! Admins and managers CANNOT add! */}
          {canAdd && (
            <button
              onClick={() => {
                setNewRow((prev: any) => ({
                  ...prev,
                  intern_name: user ? user.full_name : prev.intern_name,
                  task_name: 'Learning',
                  start_date: new Date().toISOString().split('T')[0],
                }));
                setIsAddTaskModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ml-auto"
            >
              <Plus size={16} />
              <span>Add Learning</span>
            </button>
          )}
        </div>

        {/* Table View */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead className="bg-white dark:bg-[#131b2e] border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-400 dark:text-slate-400">
              <tr>
                {isManagerOrAdmin && (
                  <th className="px-6 py-4 font-semibold text-left">Intern</th>
                )}
                <th className="px-6 py-4 font-semibold text-left">Task</th>
                <th className="px-6 py-4 font-semibold text-left">Dates</th>
                <th className="px-6 py-4 font-semibold text-left">Status</th>
                <th className="px-6 py-4 font-semibold text-left">Completion</th>
              </tr>
            </thead>
            <tbody className="text-sm text-slate-700 dark:text-slate-200 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#131b2e]">
              {logsLoading ? (
                <tr>
                  <td colSpan={isManagerOrAdmin ? 5 : 4} className="py-16 text-center text-slate-400 dark:text-slate-500 font-medium">
                    Loading learning tasks...
                  </td>
                </tr>
              ) : filteredAndSortedLogs.length === 0 ? (
                <tr>
                  <td colSpan={isManagerOrAdmin ? 5 : 4} className="py-16 text-center text-slate-400 dark:text-slate-500 font-medium">
                    No learning logs found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredAndSortedLogs.map((log) => {
                  const taskInfo = getTaskDisplay(log);
                  const avatar = getAvatarInfo(log.intern_name);
                  const isCompleted = (log.status || '').toLowerCase() === 'completed';
                  const isInProgress = (log.status || '').toLowerCase() === 'in progress';

                  return (
                    <tr
                      key={log.id}
                      onContextMenu={(e) => handleContextMenu(e, log)}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* 1. Intern Column: ONLY shown for Managers/Admins */}
                      {isManagerOrAdmin && (
                        <td className="px-6 py-4 align-top">
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 ${avatar.bg}`}>
                              {avatar.initials}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white text-sm leading-snug">
                                {log.intern_name || '—'}
                              </div>
                              <div className="text-xs text-slate-400 dark:text-slate-400 font-medium leading-tight mt-0.5">
                                {log.team_involved || 'General'}
                              </div>
                            </div>
                          </div>
                        </td>
                      )}

                      {/* 2. Task Column */}
                      <td
                        className="px-6 py-4 align-top cursor-context-menu"
                        onContextMenu={(e) => handleContextMenu(e, log)}
                        title="Right click for options (Edit / Delete)"
                      >
                        <div className="font-bold text-slate-900 dark:text-white text-sm leading-snug">
                          {taskInfo.title}
                        </div>
                        <div className="text-xs text-slate-400 dark:text-slate-400 font-medium leading-tight mt-0.5">
                          {taskInfo.subtitle}
                        </div>
                      </td>

                      {/* 3. Dates Column */}
                      <td className="px-6 py-4 align-top whitespace-nowrap">
                        <span className="font-medium text-slate-900 dark:text-white text-sm">
                          {formatStartEndDates(log.start_date, log.completion_date)}
                        </span>
                      </td>

                      {/* 4. Status Column: Editable by intern only, Read-Only for managers/admins */}
                      <td className="px-6 py-4 align-top">
                        {canEdit ? (
                          <div className="relative inline-flex items-center">
                            <div
                              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                                isCompleted
                                  ? 'bg-[#e7f8ef] dark:bg-emerald-950/40 text-[#168050] dark:text-emerald-400 border-[#b9ebd2] dark:border-emerald-800/50'
                                  : isInProgress
                                  ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800/50'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <span>{log.status || 'To Do'}</span>
                              <ChevronDown size={13} className="opacity-70" />
                            </div>
                            <select
                              value={log.status}
                              onChange={(e) => handleUpdate(log.id, 'status', e.target.value)}
                              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                            >
                              <option value="To Do">To Do</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Completed">Completed</option>
                            </select>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
                              isCompleted
                                ? 'bg-[#e7f8ef] dark:bg-emerald-950/40 text-[#168050] dark:text-emerald-400 border-[#b9ebd2] dark:border-emerald-800/50'
                                : isInProgress
                                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800/50'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {log.status || 'To Do'}
                          </span>
                        )}
                      </td>

                      {/* 5. Completion Column: Editable by intern only, Read-Only for managers/admins */}
                      <td className="px-6 py-4 align-top">
                        {canEdit ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              defaultValue={log.completion_percentage || 0}
                              onBlur={(e) => handleUpdate(log.id, 'completion_percentage', Number(e.target.value))}
                              className="w-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-1.5 py-0.5 text-xs font-semibold text-slate-700 dark:text-slate-200 text-center outline-none focus:border-blue-400"
                            />
                            <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">%</span>
                          </div>
                        ) : (
                          <span className="inline-block text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1">
                            {log.completion_percentage || 0}%
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Task / Add Learning Modal */}
      {isAddTaskModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-[#131b2e] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Log Your Learning</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Record what you learned today for your mentors and managers to review.</p>
              </div>
              <button
                onClick={() => setIsAddTaskModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddRow();
                setIsAddTaskModalOpen(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Intern</label>
                {isIntern && user ? (
                  <div className="flex items-center gap-2 px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">{user.full_name}</span>
                    <span className="text-xs text-slate-400 dark:text-slate-500">({user.email})</span>
                  </div>
                ) : (
                  <>
                    <input
                      type="text"
                      list="modal-intern-list"
                      value={newRow.intern_name}
                      onChange={(e) => setNewRow({ ...newRow, intern_name: e.target.value })}
                      placeholder="Select or enter intern name..."
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                      required
                    />
                    <datalist id="modal-intern-list">
                      {internsList.map((intern: any) => (
                        <option key={intern.id} value={intern.user?.full_name || intern.full_name} />
                      ))}
                    </datalist>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Topic / What did you learn?</label>
                <input
                  type="text"
                  value={newRow.description}
                  onChange={(e) => setNewRow({ ...newRow, description: e.target.value })}
                  placeholder="e.g. Git/GitHub (CLI, branching, commits, PR) or FastAPI Basics"
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Category / Task</label>
                  <input
                    type="text"
                    value={newRow.task_name}
                    onChange={(e) => setNewRow({ ...newRow, task_name: e.target.value })}
                    placeholder="e.g. Learning"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Team / Track</label>
                  <input
                    type="text"
                    value={newRow.team_involved}
                    onChange={(e) => setNewRow({ ...newRow, team_involved: e.target.value })}
                    placeholder="e.g. Frontend, Backend"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={newRow.start_date}
                    onChange={(e) => setNewRow({ ...newRow, start_date: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Completion Date</label>
                  <input
                    type="date"
                    value={newRow.completion_date}
                    onChange={(e) => setNewRow({ ...newRow, completion_date: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={newRow.status}
                    onChange={(e) => setNewRow({ ...newRow, status: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="To Do">To Do</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Completion %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={newRow.completion_percentage}
                    onChange={(e) => setNewRow({ ...newRow, completion_percentage: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setIsAddTaskModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLogMutation.isPending}
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  {createLogMutation.isPending ? 'Saving...' : (isIntern ? 'Log Learning' : 'Add Task')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {contextMenu.visible && contextMenu.log && (
        <div
          style={{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }}
          className="fixed z-50 min-w-[170px] bg-white dark:bg-[#131b2e] rounded-xl shadow-2xl border border-slate-200/90 dark:border-slate-800 py-1 animate-in fade-in zoom-in-95 duration-75 overflow-hidden select-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
            Task Actions
          </div>
          <button
            type="button"
            onClick={() => handleOpenEdit(contextMenu.log!)}
            className="w-full px-3.5 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 dark:hover:text-blue-400 flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <Edit2 size={15} className="text-slate-400 dark:text-slate-500" />
            <span className="font-medium">Edit</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenDelete(contextMenu.log!)}
            className="w-full px-3.5 py-2 text-left text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2.5 transition-colors cursor-pointer border-t border-slate-100 dark:border-slate-800"
          >
            <Trash2 size={15} className="text-red-500" />
            <span className="font-medium">Delete</span>
          </button>
        </div>
      )}

      {/* Edit Task Modal */}
      {isEditModalOpen && editingLog && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-100">
          <div className="bg-white dark:bg-[#131b2e] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-6 animate-in zoom-in-95 duration-100">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Edit Learning Task</h2>
              <button
                type="button"
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingLog(null);
                }}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveEdit();
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Topic / What did you learn?</label>
                <input
                  type="text"
                  value={editFormData.description}
                  onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                  placeholder="e.g. Git/GitHub (CLI, branching, commits, PR) or FastAPI Basics"
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Category / Task</label>
                  <input
                    type="text"
                    value={editFormData.task_name}
                    onChange={(e) => setEditFormData({ ...editFormData, task_name: e.target.value })}
                    placeholder="e.g. Learning"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Team / Track</label>
                  <input
                    type="text"
                    value={editFormData.team_involved}
                    onChange={(e) => setEditFormData({ ...editFormData, team_involved: e.target.value })}
                    placeholder="e.g. Frontend, Backend"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={editFormData.start_date}
                    onChange={(e) => setEditFormData({ ...editFormData, start_date: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Completion Date</label>
                  <input
                    type="date"
                    value={editFormData.completion_date}
                    onChange={(e) => setEditFormData({ ...editFormData, completion_date: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={editFormData.status}
                    onChange={(e) => {
                      const newStatus = e.target.value;
                      setEditFormData({
                        ...editFormData,
                        status: newStatus,
                        completion_percentage: newStatus === 'Completed' ? 100 : editFormData.completion_percentage
                      });
                    }}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="To Do">To Do</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Completion %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={editFormData.completion_percentage}
                    onChange={(e) => setEditFormData({ ...editFormData, completion_percentage: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setEditingLog(null);
                  }}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateLogMutation.isPending}
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  {updateLogMutation.isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {logToDelete && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-100">
          <div className="bg-white dark:bg-[#131b2e] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-sm p-6 animate-in zoom-in-95 duration-100">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Delete Learning Task?</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 leading-relaxed">
              Are you sure you want to delete <span className="font-semibold text-slate-700 dark:text-slate-200">"{logToDelete.description || logToDelete.task_name || 'this task'}"</span>? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setLogToDelete(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteLogMutation.isPending}
                onClick={() => {
                  deleteLogMutation.mutate(logToDelete.id);
                  setLogToDelete(null);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {deleteLogMutation.isPending ? 'Deleting...' : 'Delete Task'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Material Modal */}
      {isMaterialModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-[#131b2e] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-slate-800 dark:text-white mb-4">Upload Reference Material</h2>
            <form onSubmit={handleUploadMaterial} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Title</label>
                <input type="text" required value={materialTitle} onChange={e => setMaterialTitle(e.target.value)} className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">File</label>
                <input type="file" onChange={e => setMaterialFile(e.target.files?.[0] || null)} className="w-full text-sm text-slate-500 dark:text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 dark:file:bg-blue-950/60 file:text-blue-700 dark:file:text-blue-400 hover:file:bg-blue-100" />
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <button type="button" onClick={() => setIsMaterialModalOpen(false)} className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium text-sm cursor-pointer">Cancel</button>
                <button type="submit" disabled={uploadMaterialMutation.isPending} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium text-sm flex items-center gap-2 cursor-pointer disabled:opacity-50">
                  {uploadMaterialMutation.isPending ? 'Uploading...' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Reference Documents Popup Viewer Modal */}
      {isDocViewerOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-6 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#131b2e] rounded-2xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0f172a] shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-xs">
                  <FileText size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Reference Materials & Plans</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Curricula, documentation, and guides for interns</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {canManageMaterials && (
                  <button
                    onClick={() => setIsMaterialModalOpen(true)}
                    className="flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 px-3 py-1.5 rounded-lg transition-colors cursor-pointer mr-1"
                  >
                    <Plus size={14} /> Upload New
                  </button>
                )}
                <button
                  onClick={() => setIsDocViewerOpen(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            {materials.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/40 dark:bg-[#0b0f19]">
                <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-4">
                  <FolderOpen size={32} />
                </div>
                <h3 className="text-base font-bold text-slate-800 dark:text-white mb-1">No reference materials found</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto mb-6">
                  {canManageMaterials
                    ? "Upload reference documentation or learning plans for interns."
                    : "No reference documents have been uploaded by mentors yet. Check back soon!"}
                </p>
                {canManageMaterials && (
                  <button
                    onClick={() => setIsMaterialModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
                  >
                    <Plus size={16} /> Upload First Document
                  </button>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
                {/* Document List Sidebar */}
                <div className="w-full md:w-72 border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0e1626] p-4 overflow-y-auto shrink-0 space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2 block mb-2">
                    Available Documents ({materials.length})
                  </span>
                  {materials.map((m: any) => {
                    const isSelected = (currentDoc?.id === m.id);
                    const isPdf = m.file_url?.toLowerCase().endsWith('.pdf') || m.file_type === 'pdf';
                    return (
                      <div
                        key={m.id}
                        onClick={() => setSelectedMaterial(m)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between group ${
                          isSelected
                            ? 'bg-blue-50/90 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-200 shadow-xs'
                            : 'bg-white dark:bg-[#131b2e] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 pr-2">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/40 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                          }`}>
                            <FileText size={16} />
                          </div>
                          <div className="truncate">
                            <p className="text-sm font-semibold truncate leading-snug">{m.title}</p>
                            <p className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">
                              {isPdf ? 'PDF Document' : (m.file_type || 'Document')}
                            </p>
                          </div>
                        </div>

                        {canManageMaterials && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm(`Are you sure you want to delete "${m.title}"?`)) {
                                deleteMaterialMutation.mutate(m.id);
                                if (selectedMaterial?.id === m.id) {
                                  setSelectedMaterial(materials.find((item: any) => item.id !== m.id) || null);
                                }
                              }
                            }}
                            className="text-slate-400 hover:text-red-600 p-1.5 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors opacity-60 group-hover:opacity-100 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Active Document Display & Actions */}
                {currentDoc && (() => {
                  const resolvedDocUrl = resolveFileUrl(currentDoc.file_url);
                  return (
                    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-[#131b2e] overflow-hidden">
                      {/* Active Doc Bar */}
                      <div className="flex items-center justify-between px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131b2e] shrink-0">
                        <div className="flex items-center gap-2 truncate">
                          <span className="font-bold text-slate-800 dark:text-white text-sm truncate">{currentDoc.title}</span>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded">
                            {currentDoc.file_type || 'Document'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={resolvedDocUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                          >
                            <ExternalLink size={13} />
                            <span>Open in Tab</span>
                          </a>
                          <a
                            href={resolvedDocUrl}
                            download
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
                          >
                            <Download size={13} />
                            <span>Download</span>
                          </a>
                        </div>
                      </div>

                      {/* Preview Viewport */}
                      <div className="flex-1 p-4 bg-slate-100/70 dark:bg-[#0b0f19] overflow-auto flex items-center justify-center min-h-0">
                        {currentDoc.file_url?.toLowerCase().endsWith('.pdf') || currentDoc.file_type === 'pdf' ? (
                          <iframe
                            src={resolvedDocUrl}
                            className="w-full h-full rounded-xl border border-slate-300 dark:border-slate-700 shadow-inner bg-white"
                            title={currentDoc.title}
                          />
                        ) : currentDoc.file_url?.match(/\.(png|jpe?g|webp|gif|svg)($|\?)/i) || ['png', 'jpg', 'jpeg', 'webp'].includes(currentDoc.file_type) ? (
                          <div className="w-full h-full overflow-auto flex items-center justify-center p-2">
                            <img
                              src={resolvedDocUrl}
                              alt={currentDoc.title}
                              className="max-h-full max-w-full object-contain rounded-xl shadow-md border border-slate-200 dark:border-slate-700"
                            />
                          </div>
                        ) : (
                          <div className="text-center p-8 bg-white dark:bg-[#131b2e] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm max-w-md">
                            <FileText size={48} className="text-blue-500 mx-auto mb-3" />
                            <h4 className="text-base font-bold text-slate-800 dark:text-white mb-1">{currentDoc.title}</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Click below to open or download this reference file.</p>
                            <a
                              href={resolvedDocUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 cursor-pointer"
                            >
                              <ExternalLink size={14} /> Open File
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
