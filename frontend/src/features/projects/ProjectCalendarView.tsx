import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { projectApi, orgApi } from '../../services/api';
import type { Task, Milestone, ETAStatus } from '../../types';
import { Button, Avatar, Badge, Spinner, Modal } from '../../components/ui';
import { TASK_STATUS_CONFIG, PRIORITY_CONFIG, formatDate } from '../../utils';
import {
  ChevronLeft, ChevronRight, Plus,
  AlertTriangle, CheckCircle2, Clock, ShieldAlert, Diamond, Search, X,
  Layers, User as UserIcon
} from 'lucide-react';

interface ProjectCalendarViewProps {
  projectId: number;
  onSelectTask: (task: Task) => void;
  onAddTaskOnDate?: (dateStr: string) => void;
}

type CalendarViewMode = 'month' | 'week' | 'day';

const ETA_CONFIG: Record<ETAStatus, { label: string; bg: string; text: string; icon: any }> = {
  on_track: { label: 'On Track', bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', icon: CheckCircle2 },
  at_risk: { label: 'At Risk', bg: 'bg-amber-50 border-amber-200', text: 'text-amber-700', icon: AlertTriangle },
  delayed: { label: 'Delayed', bg: 'bg-rose-50 border-rose-200', text: 'text-rose-700', icon: Clock },
  blocked: { label: 'Blocked', bg: 'bg-purple-50 border-purple-200', text: 'text-purple-700', icon: ShieldAlert },
  completed: { label: 'Completed', bg: 'bg-slate-50 border-slate-200', text: 'text-slate-600', icon: CheckCircle2 },
};

const STATUS_PILL_STYLES: Record<string, { bg: string; text: string; border: string; accent: string }> = {
  not_started: { bg: 'bg-slate-50 hover:bg-slate-100', text: 'text-slate-700', border: 'border-slate-200', accent: 'bg-slate-400' },
  in_progress: { bg: 'bg-blue-50/80 hover:bg-blue-100', text: 'text-blue-900', border: 'border-blue-200', accent: 'bg-blue-600' },
  in_review:   { bg: 'bg-purple-50/80 hover:bg-purple-100', text: 'text-purple-900', border: 'border-purple-200', accent: 'bg-purple-600' },
  blocked:     { bg: 'bg-rose-50/80 hover:bg-rose-100', text: 'text-rose-900', border: 'border-rose-200', accent: 'bg-rose-600' },
  completed:   { bg: 'bg-emerald-50/70 hover:bg-emerald-100', text: 'text-emerald-800 line-through opacity-75', border: 'border-emerald-200', accent: 'bg-emerald-600' },
  cancelled:   { bg: 'bg-slate-100 hover:bg-slate-200', text: 'text-slate-500 line-through opacity-70', border: 'border-slate-300', accent: 'bg-slate-400' },
};

// Helper to normalize any backend date string ('19-Aug-2026', '19-Aug-26', '2026-08-19', ISO) to 'YYYY-MM-DD'
function normalizeDateStr(dStr: string | null | undefined): string {
  if (!dStr) return '';
  const trimmed = String(dStr).trim();
  if (!trimmed || trimmed === '—' || trimmed === '-') return '';
  
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.substring(0, 10);
  }
  
  const parts = trimmed.split('-');
  if (parts.length === 3) {
    const day = parts[0].padStart(2, '0');
    const monthStr = parts[1].substring(0, 3).toLowerCase();
    const months: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
    };
    const month = months[monthStr];
    if (month) {
      let yr = parts[2];
      if (yr.length === 2) yr = '20' + yr;
      return `${yr}-${month}-${day}`;
    }
  }

  const slashParts = trimmed.split('/');
  if (slashParts.length === 3) {
    const p0 = slashParts[0].padStart(2, '0');
    const p1 = slashParts[1].padStart(2, '0');
    let p2 = slashParts[2];
    if (p2.length === 2) p2 = '20' + p2;
    if (p2.length === 4) {
      return `${p2}-${p1}-${p0}`;
    }
  }

  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

export default function ProjectCalendarView({ projectId, onSelectTask, onAddTaskOnDate }: ProjectCalendarViewProps) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  
  // Filters
  const [assigneeFilter, setAssigneeFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [unscheduledOpen, setUnscheduledOpen] = useState(false);
  const [dayModalDate, setDayModalDate] = useState<string | null>(null);

  // Fetch project members/employees for filter
  const { data: project } = useQuery({
    queryKey: ['project', projectId],
    queryFn: async () => { const r = await projectApi.get(projectId); return r.data; },
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees', project?.organization_id],
    queryFn: async () => { const r = await orgApi.employees(project.organization_id); return r.data; },
    enabled: !!project?.organization_id,
  });

  // Fetch calendar payload
  const { data: calendarData, isLoading } = useQuery({
    queryKey: ['calendar', projectId, assigneeFilter, statusFilter, priorityFilter],
    queryFn: async () => {
      const params: Record<string, any> = {};
      if (assigneeFilter) params.assignee_id = Number(assigneeFilter);
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;
      const r = await projectApi.getCalendar(projectId, params);
      return r.data;
    },
    enabled: !!projectId,
  });

  const scheduledTasks: Task[] = calendarData?.scheduled_tasks || [];
  const unscheduledTasks: Task[] = calendarData?.unscheduled_tasks || [];
  const milestones: Milestone[] = calendarData?.milestones || [];

  // Filter by search query
  const filteredTasks = useMemo(() => {
    if (!searchQuery.trim()) return scheduledTasks;
    const q = searchQuery.toLowerCase();
    return scheduledTasks.filter(t => t.title.toLowerCase().includes(q) || (t.assignee_name && t.assignee_name.toLowerCase().includes(q)));
  }, [scheduledTasks, searchQuery]);

  // Navigate dates
  const handlePrev = () => {
    const d = new Date(currentDate);
    if (viewMode === 'month') d.setMonth(d.getMonth() - 1);
    else if (viewMode === 'week') d.setDate(d.getDate() - 7);
    else d.setDate(d.getDate() - 1);
    setCurrentDate(d);
  };

  const handleNext = () => {
    const d = new Date(currentDate);
    if (viewMode === 'month') d.setMonth(d.getMonth() + 1);
    else if (viewMode === 'week') d.setDate(d.getDate() + 7);
    else d.setDate(d.getDate() + 1);
    setCurrentDate(d);
  };

  const handleToday = () => setCurrentDate(new Date());

  // Month View calculations
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthMatrix = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    // Monday as start of week (0=Mon, 6=Sun)
    let startDay = firstDay.getDay() - 1;
    if (startDay < 0) startDay = 6;

    const days: { date: Date; isCurrentMonth: boolean; dateStr: string }[] = [];
    
    // Prev month padding
    for (let i = startDay - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({ date: d, isCurrentMonth: false, dateStr: dStr });
    }

    // Current month days
    for (let i = 1; i <= lastDay.getDate(); i++) {
      const d = new Date(year, month, i);
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      days.push({ date: d, isCurrentMonth: true, dateStr });
    }

    // Next month padding to fill exact complete weeks (35 or 42 cells)
    const totalWeeks = Math.ceil(days.length / 7);
    const targetCount = totalWeeks * 7;
    const remaining = targetCount - days.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({ date: d, isCurrentMonth: false, dateStr: dStr });
    }

    return days;
  }, [year, month]);

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  // Map tasks and milestones to normalized date strings (YYYY-MM-DD)
  const itemsByDate = useMemo(() => {
    const map: Record<string, { tasks: Task[]; milestones: Milestone[] }> = {};

    filteredTasks.forEach(t => {
      const startKey = normalizeDateStr(t.start_date);
      const dueKey = normalizeDateStr(t.due_date);

      const datesToMap = new Set<string>();
      if (dueKey) datesToMap.add(dueKey);
      if (startKey) datesToMap.add(startKey);

      if (datesToMap.size === 0 && t.created_at) {
        const createdKey = normalizeDateStr(t.created_at);
        if (createdKey) datesToMap.add(createdKey);
      }

      datesToMap.forEach(dateKey => {
        if (!map[dateKey]) map[dateKey] = { tasks: [], milestones: [] };
        if (!map[dateKey].tasks.some(existing => existing.id === t.id)) {
          map[dateKey].tasks.push(t);
        }
      });
    });

    milestones.forEach(m => {
      const mKey = normalizeDateStr(m.target_date);
      if (mKey) {
        if (!map[mKey]) map[mKey] = { tasks: [], milestones: [] };
        map[mKey].milestones.push(m);
      }
    });

    return map;
  }, [filteredTasks, milestones]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-96 gap-3">
        <Spinner className="w-8 h-8 text-blue-600" />
        <p className="text-xs text-slate-500 font-medium">Loading project calendar...</p>
      </div>
    );
  }

  const numWeeks = monthMatrix.length / 7;

  return (
    <div className="flex flex-col h-full w-full bg-slate-50 select-none overflow-hidden">
      {/* ── Enterprise Control Header ───────────────────────────────── */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
        {/* Left: View Switcher + Date Navigation */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Segmented View Switcher */}
          <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            {(['month', 'week', 'day'] as CalendarViewMode[]).map(m => (
              <button
                key={m}
                onClick={() => setViewMode(m)}
                className={`px-3 py-1 text-xs font-semibold rounded-md capitalize transition-all ${
                  viewMode === m
                    ? 'bg-white text-blue-700 shadow-xs font-bold border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {/* Date Navigation Controls */}
          <div className="flex items-center gap-1">
            <button
              onClick={handlePrev}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors shadow-2xs"
              title="Previous"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              onClick={handleToday}
              className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 transition-colors shadow-2xs"
            >
              Today
            </button>
            <button
              onClick={handleNext}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors shadow-2xs"
              title="Next"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {/* Current Month & Year Display */}
          <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight ml-1">
            {currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
          </h2>
        </div>

        {/* Right: Search & Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Search Input */}
          <div className="relative w-36 sm:w-44">
            <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 focus:bg-white transition-all text-slate-800"
            />
          </div>

          {/* Assignee Filter */}
          <select
            value={assigneeFilter}
            onChange={e => setAssigneeFilter(e.target.value)}
            className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer shadow-2xs"
          >
            <option value="">All Assignees</option>
            {employees.map((emp: any) => (
              <option key={emp.id} value={emp.id}>{emp.full_name}</option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer shadow-2xs"
          >
            <option value="">All Statuses</option>
            {Object.entries(TASK_STATUS_CONFIG).map(([v, cfg]) => (
              <option key={v} value={v}>{cfg.label}</option>
            ))}
          </select>

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={e => setPriorityFilter(e.target.value)}
            className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer shadow-2xs"
          >
            <option value="">All Priorities</option>
            {Object.entries(PRIORITY_CONFIG).map(([v, cfg]) => (
              <option key={v} value={v}>{cfg.label}</option>
            ))}
          </select>

          {/* Unscheduled Tasks Button */}
          <button
            onClick={() => setUnscheduledOpen(!unscheduledOpen)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all shadow-2xs ${
              unscheduledOpen
                ? 'bg-blue-50 text-blue-700 border-blue-300'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Layers size={12} />
            <span>Unscheduled</span>
            {unscheduledTasks.length > 0 && (
              <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 py-0.2 rounded-full border border-amber-300">
                {unscheduledTasks.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ── Main Calendar Body ──────────────────────────────────────── */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* ── Month View: Clean Crisp Enterprise Grid ────────────────── */}
        {viewMode === 'month' && (
          <div className="flex-1 min-h-0 flex flex-col p-2.5 sm:p-4 overflow-hidden">
            {/* Outer Box */}
            <div className="bg-white border border-slate-300 rounded-xl shadow-xs overflow-hidden flex flex-col flex-1 min-h-0">
              {/* Day Header Row */}
              <div className="grid grid-cols-7 border-b border-slate-300 bg-slate-50 divide-x divide-slate-300 flex-shrink-0">
                {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((day, dIdx) => (
                  <div
                    key={day}
                    className={`py-2 text-center text-[11px] font-bold tracking-wider ${
                      dIdx >= 5 ? 'text-slate-400 bg-slate-100/60' : 'text-slate-700'
                    }`}
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Day Cells Grid filling 100% remaining height without overflow */}
              <div
                className="grid grid-cols-7 flex-1 min-h-0 divide-x divide-y divide-slate-300 bg-slate-200"
                style={{
                  gridTemplateRows: `repeat(${numWeeks}, minmax(0, 1fr))`
                }}
              >
                {monthMatrix.map((cell, idx) => {
                  const dayItems = itemsByDate[cell.dateStr] || { tasks: [], milestones: [] };
                  const isToday = cell.dateStr === todayStr;
                  const totalItems = dayItems.milestones.length + dayItems.tasks.length;
                  
                  // Show 1 item cleanly + extra pill to prevent vertical slice
                  const maxVisible = numWeeks >= 6 ? (totalItems > 1 ? 1 : 1) : (totalItems > 2 ? 1 : 2);
                  const visibleMilestones = dayItems.milestones.slice(0, 1);
                  const visibleTasks = dayItems.tasks.slice(0, Math.max(0, maxVisible - visibleMilestones.length));
                  const extraCount = totalItems - (visibleMilestones.length + visibleTasks.length);

                  return (
                    <div
                      key={idx}
                      onClick={() => {
                        if (totalItems > 0) {
                          setDayModalDate(cell.dateStr);
                        } else if (onAddTaskOnDate) {
                          onAddTaskOnDate(cell.dateStr);
                        }
                      }}
                      className={`group p-1 sm:p-1.5 flex flex-col justify-start transition-colors relative cursor-pointer overflow-hidden min-h-0 ${
                        !cell.isCurrentMonth
                          ? 'bg-slate-50/80 text-slate-400'
                          : isToday
                          ? 'bg-blue-50/30'
                          : 'bg-white hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Cell Header: Quick Add (+) on Left & Day Number on Right */}
                      <div className="flex items-center justify-between mb-1 flex-shrink-0">
                        {onAddTaskOnDate ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddTaskOnDate(cell.dateStr);
                            }}
                            className="opacity-0 group-hover:opacity-100 hover:bg-blue-50 hover:text-blue-600 p-0.5 rounded text-slate-400 transition-all"
                            title="Add task on this date"
                          >
                            <Plus size={11} />
                          </button>
                        ) : <div />}

                        <span
                          className={`text-[11px] font-bold flex items-center justify-center rounded-full transition-all ${
                            isToday
                              ? 'bg-blue-600 text-white w-5 h-5 shadow-xs'
                              : cell.isCurrentMonth
                              ? 'text-slate-700 pr-0.5'
                              : 'text-slate-400 pr-0.5'
                          }`}
                        >
                          {cell.date.getDate()}
                        </span>
                      </div>

                      {/* Items Stack — never clipped */}
                      <div className="flex flex-col gap-1 flex-1 min-h-0 justify-start overflow-hidden">
                        {/* Milestone Pill */}
                        {visibleMilestones.map(m => (
                          <div
                            key={m.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDayModalDate(cell.dateStr);
                            }}
                            className="bg-amber-500 hover:bg-amber-600 text-white px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 truncate shadow-2xs border border-amber-600 transition-colors flex-shrink-0 h-[20px]"
                            title={`Milestone: ${m.name}`}
                          >
                            <Diamond size={9} className="fill-current flex-shrink-0" />
                            <span className="truncate">{m.name}</span>
                          </div>
                        ))}

                        {/* Task Compact Pill with Clean Status Borders */}
                        {visibleTasks.map(task => {
                          const pillStyle = STATUS_PILL_STYLES[task.status] || STATUS_PILL_STYLES['not_started'];
                          const pc = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG['medium'];

                          return (
                            <div
                              key={task.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTask(task);
                              }}
                              className={`group/task px-1.5 py-0.5 rounded border text-left flex items-center justify-between gap-1 transition-all shadow-2xs hover:shadow-xs flex-shrink-0 h-[20px] ${pillStyle.bg} ${pillStyle.border}`}
                              title={task.title}
                            >
                              <div className="flex items-center gap-1 min-w-0 flex-1">
                                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${pc.dot}`} />
                                <span className={`text-[10.5px] font-semibold truncate leading-none ${pillStyle.text}`}>
                                  {task.title}
                                </span>
                              </div>

                              {task.assignee_name && (
                                <span className="text-[9px] font-bold text-slate-500 bg-slate-100/90 rounded px-1 flex-shrink-0">
                                  {task.assignee_name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                                </span>
                              )}
                            </div>
                          );
                        })}

                        {/* Extra Tasks Badge */}
                        {extraCount > 0 && (
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setDayModalDate(cell.dateStr);
                            }}
                            className="text-[10px] font-bold text-blue-600 hover:text-blue-800 hover:bg-blue-50 px-1 py-0.2 rounded text-left cursor-pointer transition-colors flex-shrink-0"
                          >
                            +{extraCount} more...
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── Week View ────────────────────────────────────────────── */}
        {viewMode === 'week' && (
          <div className="flex-1 p-4 overflow-auto">
            <div className="grid grid-cols-7 gap-3 min-h-[550px] h-full min-w-[700px]">
              {Array.from({ length: 7 }).map((_, i) => {
                const d = new Date(currentDate);
                const dayOfWeek = d.getDay() || 7;
                d.setDate(d.getDate() - dayOfWeek + 1 + i);
                const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                const dayItems = itemsByDate[dateStr] || { tasks: [], milestones: [] };
                const isToday = dateStr === todayStr;

                return (
                  <div
                    key={dateStr}
                    className={`bg-white border rounded-xl p-3 flex flex-col gap-2.5 shadow-xs transition-all ${
                      isToday ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-300'
                    }`}
                  >
                    <div className="border-b border-slate-200 pb-2 flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                          {d.toLocaleDateString('default', { weekday: 'short' })}
                        </span>
                        <span className={`text-base font-extrabold ${isToday ? 'text-blue-600' : 'text-slate-900'}`}>
                          {d.getDate()}
                        </span>
                      </div>
                      {onAddTaskOnDate && (
                        <button
                          onClick={() => onAddTaskOnDate(dateStr)}
                          className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                          title="Add task"
                        >
                          <Plus size={14} />
                        </button>
                      )}
                    </div>

                    <div className="space-y-2 flex-1 overflow-auto">
                      {dayItems.milestones.map(m => (
                        <div key={m.id} className="bg-amber-500 text-white p-2 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs border border-amber-600">
                          <Diamond size={12} />
                          <span className="truncate">{m.name}</span>
                        </div>
                      ))}

                      {dayItems.tasks.map(task => {
                        const pillStyle = STATUS_PILL_STYLES[task.status] || STATUS_PILL_STYLES['not_started'];
                        const pc = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG['medium'];

                        return (
                          <div
                            key={task.id}
                            onClick={() => onSelectTask(task)}
                            className={`border p-2.5 rounded-xl cursor-pointer transition-all space-y-1.5 shadow-2xs ${pillStyle.bg} ${pillStyle.border}`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span className={`text-xs font-bold line-clamp-2 leading-tight ${pillStyle.text}`}>{task.title}</span>
                              <span className={`w-2 h-2 rounded-full flex-shrink-0 mt-1 ${pc.dot}`} />
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${TASK_STATUS_CONFIG[task.status]?.bg} ${TASK_STATUS_CONFIG[task.status]?.color}`}>
                                {TASK_STATUS_CONFIG[task.status]?.label}
                              </span>
                              {task.assignee_name && <Avatar name={task.assignee_name} size="xs" />}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Day View ─────────────────────────────────────────────── */}
        {viewMode === 'day' && (
          <div className="flex-1 p-6 overflow-auto max-w-3xl mx-auto w-full">
            <div className="bg-white border border-slate-300 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">
                    {currentDate.toLocaleDateString('default', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                  </h3>
                  <span className="text-xs text-slate-500 font-medium">Scheduled Work & Milestones</span>
                </div>
                {onAddTaskOnDate && (
                  <Button variant="primary" size="sm" onClick={() => {
                    const dStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
                    onAddTaskOnDate(dStr);
                  }}>
                    <Plus size={14} /> Add Task
                  </Button>
                )}
              </div>

              {(() => {
                const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
                const dayItems = itemsByDate[dateStr] || { tasks: [], milestones: [] };
                if (dayItems.tasks.length === 0 && dayItems.milestones.length === 0) {
                  return <p className="text-sm text-slate-400 text-center py-12">No scheduled tasks or milestones on this date.</p>;
                }
                return (
                  <div className="space-y-3">
                    {dayItems.milestones.map(m => (
                      <div key={m.id} className="bg-amber-50 border border-amber-300 text-amber-900 p-3.5 rounded-xl flex items-center justify-between shadow-2xs">
                        <div className="flex items-center gap-2.5">
                          <Diamond size={16} className="text-amber-600 fill-current" />
                          <span className="font-bold text-sm">{m.name}</span>
                        </div>
                        <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full border border-amber-300">Milestone</span>
                      </div>
                    ))}
                    {dayItems.tasks.map(task => {
                      const pillStyle = STATUS_PILL_STYLES[task.status] || STATUS_PILL_STYLES['not_started'];
                      const pc = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG['medium'];

                      return (
                        <div
                          key={task.id}
                          onClick={() => onSelectTask(task)}
                          className="bg-white border border-slate-200 hover:border-blue-500 p-4 rounded-xl shadow-xs hover:shadow-md cursor-pointer transition-all flex items-center justify-between gap-4"
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${pc.dot}`} />
                              <h4 className="text-sm font-bold text-slate-900 truncate">{task.title}</h4>
                            </div>
                            {task.description && <p className="text-xs text-slate-500 line-clamp-1 ml-4.5">{task.description}</p>}
                          </div>
                          <div className="flex items-center gap-3 flex-shrink-0">
                            <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${TASK_STATUS_CONFIG[task.status]?.bg} ${TASK_STATUS_CONFIG[task.status]?.color}`}>
                              {TASK_STATUS_CONFIG[task.status]?.label}
                            </span>
                            {task.assignee_name && <Avatar name={task.assignee_name} size="sm" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ── Unscheduled Tasks Drawer ────────────────────────────── */}
        {unscheduledOpen && (
          <div className="w-80 bg-white border-l border-slate-200 flex flex-col shadow-2xl z-20 animate-in slide-in-from-right duration-200">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Unscheduled Tasks</h3>
                <p className="text-xs text-slate-500">Tasks without start or due date</p>
              </div>
              <button
                onClick={() => setUnscheduledOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4 space-y-2.5">
              {unscheduledTasks.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-12">All project tasks are scheduled!</p>
              ) : (
                unscheduledTasks.map(task => (
                  <div
                    key={task.id}
                    onClick={() => onSelectTask(task)}
                    className="p-3 bg-white border border-slate-200 rounded-xl hover:border-blue-500 hover:bg-blue-50/30 cursor-pointer transition-all space-y-2 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 line-clamp-2">{task.title}</span>
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 mt-0.5 ${PRIORITY_CONFIG[task.priority]?.dot}`} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1.5 border-t border-slate-100">
                      <span>{task.assignee_name || 'Unassigned'}</span>
                      <span className="text-blue-600 font-bold hover:underline">Set Dates →</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Day Details Modal (when day / "+N more" clicked) ──────── */}
      {dayModalDate && (
        <Modal
          open={!!dayModalDate}
          onClose={() => setDayModalDate(null)}
          title={`Tasks on ${formatDate(dayModalDate)}`}
        >
          <div className="p-5 space-y-3 max-h-[460px] overflow-auto">
            {/* Quick Add Button */}
            {onAddTaskOnDate && (
              <div className="flex justify-end pb-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const targetDate = dayModalDate;
                    setDayModalDate(null);
                    onAddTaskOnDate(targetDate);
                  }}
                >
                  <Plus size={13} /> Add Task on this Date
                </Button>
              </div>
            )}

            {/* Milestones on this day */}
            {(itemsByDate[dayModalDate]?.milestones || []).map(m => (
              <div key={m.id} className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Diamond size={15} className="text-amber-600 fill-current" />
                  <span className="text-sm font-bold text-amber-900">{m.name}</span>
                </div>
                <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-300">Milestone</span>
              </div>
            ))}

            {/* Tasks list */}
            {(itemsByDate[dayModalDate]?.tasks || []).length === 0 && (itemsByDate[dayModalDate]?.milestones || []).length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No tasks scheduled on this date.</p>
            ) : (
              (itemsByDate[dayModalDate]?.tasks || []).map(task => {
                const pillStyle = STATUS_PILL_STYLES[task.status] || STATUS_PILL_STYLES['not_started'];
                const pc = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG['medium'];

                return (
                  <div
                    key={task.id}
                    onClick={() => {
                      setDayModalDate(null);
                      onSelectTask(task);
                    }}
                    className={`p-3 bg-white border rounded-xl hover:border-blue-500 cursor-pointer transition-all flex items-center justify-between gap-3 shadow-xs ${pillStyle.border}`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${pc.dot}`} />
                        <h4 className="text-xs sm:text-sm font-bold text-slate-800 truncate">{task.title}</h4>
                      </div>
                      <p className="text-xs text-slate-500 ml-4">{task.assignee_name || 'Unassigned'}</p>
                    </div>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full flex-shrink-0 border ${TASK_STATUS_CONFIG[task.status]?.bg} ${TASK_STATUS_CONFIG[task.status]?.color}`}>
                      {TASK_STATUS_CONFIG[task.status]?.label}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
