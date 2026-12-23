import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '../../components/ui';
import { ChevronLeft, ChevronRight, Plus, Trash2, FileText, Calendar as CalendarIcon } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { projectApi, holidayApi } from '../../services/api';
import LeavePolicyView from './LeavePolicyView';

const HARDCODED_HOLIDAYS = [
  { name: 'New Year', date: '01-01' },
  { name: 'Pongal', date: '01-15' },
  { name: 'Republic Day', date: '01-26' },
  { name: 'Tamil New Year', date: '04-14' },
  { name: 'Labour Day', date: '05-01' },
  { name: 'Milad-un-Nabi and Onam', date: '08-25' },
  { name: 'Vinayagar Chaturthi', date: '09-14' },
  { name: 'Gandhi Jayanthi', date: '10-02' },
  { name: 'Ayudha Pooja', date: '10-19' },
  { name: 'Diwali', date: '11-09' },
  { name: 'Christmas', date: '12-25' },
];

export default function GlobalCalendarPage() {
  const authState = useAuthStore() as any;
  const orgId = authState.orgId;
  const role = authState.role || authState.user?.role;
  const currentUserName: string = authState.user?.full_name || '';
  const isEmployeeView = role === 'employee' || role === 'intern';
  const queryClient = useQueryClient();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [sourceFilter, setSourceFilter] = useState<'all' | 'fanam' | 'holiday'>('all');
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [selectedDayOverview, setSelectedDayOverview] = useState<{ day: number; dateStr: string; tasks: any[] } | null>(null);
  const [showManageHolidays, setShowManageHolidays] = useState(false);
  const [showLeavePolicy, setShowLeavePolicy] = useState(false);
  const [newHolidayName, setNewHolidayName] = useState('');
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newEventType, setNewEventType] = useState<'holiday' | 'meeting' | 'event'>('holiday');
  const [newEventDescription, setNewEventDescription] = useState('');
  
  const isAdminOrManager = role === 'admin' || role === 'super_admin' || role === 'manager' || role === 'team_lead';

  // Fetch all FANAM Projects and aggregate their project calendar tasks
  const { data: wmProjectsTasks, isLoading: isWmLoading } = useQuery({
    queryKey: ['globalCalendarWmProjectsTasks', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      try {
        // Fast path: Fetch entire organization calendar in ONE single optimized query
        try {
          const calRes = await projectApi.getOrgCalendar(orgId);
          if (calRes?.data) {
            const scheduled = calRes.data.scheduled_tasks || [];
            const unscheduled = calRes.data.unscheduled_tasks || [];
            const milestones = calRes.data.milestones || [];

            const normalizedTasks = [...scheduled, ...unscheduled].map((t: any) => ({
              ...t,
              project_name: t.project_name || 'Project',
            }));

            const normalizedMilestones = milestones.map((m: any) => ({
              id: `m-${m.id}`,
              title: `Milestone: ${m.name}`,
              description: m.description || '',
              project_name: m.project_name || 'Project',
              assignee_name: m.owner_name || 'Project Owner',
              status: m.status || 'upcoming',
              due_date: m.target_date,
              is_milestone: true,
            }));

            return [...normalizedTasks, ...normalizedMilestones];
          }
        } catch {
          // Fallback to concurrent per-project fetch if org calendar fails
        }

        // Fallback: Fetch in parallel using Promise.all instead of serial for-loop
        const projRes = await projectApi.list(orgId);
        const projects = Array.isArray(projRes.data) ? projRes.data : [];

        const projectResults = await Promise.all(
          projects.map(async (proj: any) => {
            try {
              const calRes = await projectApi.getCalendar(proj.id);
              const scheduled = calRes.data?.scheduled_tasks || [];
              const unscheduled = calRes.data?.unscheduled_tasks || [];
              const milestones = calRes.data?.milestones || [];

              const normalizedTasks = [...scheduled, ...unscheduled].map((t: any) => ({
                ...t,
                project_name: proj.name,
              }));

              const normalizedMilestones = milestones.map((m: any) => ({
                id: `m-${m.id}`,
                title: `Milestone: ${m.name}`,
                description: m.description || '',
                project_name: proj.name,
                assignee_name: m.owner_name || 'Project Owner',
                status: m.status || 'upcoming',
                due_date: m.target_date,
                is_milestone: true,
              }));

              return [...normalizedTasks, ...normalizedMilestones];
            } catch {
              return [];
            }
          })
        );

        return projectResults.flat();
      } catch {
        return [];
      }
    },
    staleTime: 60000,
    enabled: !!orgId,
  });

  // Fetch Holidays & Events
  const { data: holidaysData, isLoading: isHolidaysLoading } = useQuery({
    queryKey: ['holidays', orgId, currentDate.getFullYear()],
    queryFn: async () => {
      const activeOrgId = orgId || 1;
      try {
        const res = await holidayApi.list(activeOrgId, { year: currentDate.getFullYear() });
        return res.data;
      } catch {
        return [];
      }
    },
  });

  const createHolidayMutation = useMutation({
    mutationFn: (data: { name: string; date: string; event_type?: string; description?: string }) => 
      holidayApi.create(orgId || 1, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['holidays', orgId] });
      setNewHolidayName('');
      setNewHolidayDate('');
      setNewEventDescription('');
      setNewEventType('holiday');
    },
  });

  const deleteHolidayMutation = useMutation({
    mutationFn: (id: number) => holidayApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['holidays', orgId] });
    },
  });

  const isLoading = isWmLoading || isHolidaysLoading;

  // Helper to normalize backend date strings (e.g., '19-Aug-2026' or '19-Aug-26') to 'YYYY-MM-DD'
  const normalizeDateStr = (dStr: string) => {
    if (!dStr) return '';
    // If already YYYY-MM-DD, just return it
    if (/^\d{4}-\d{2}-\d{2}/.test(dStr)) return dStr.split('T')[0];
    
    // Attempt parsing DD-MMM-YYYY or DD-MMM-YY
    const parts = dStr.split('-');
    if (parts.length === 3) {
      const day = parts[0].padStart(2, '0');
      const monthStr = parts[1].substring(0, 3).toLowerCase();
      const months: Record<string, string> = {
        jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
        jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
      };
      const month = months[monthStr] || '01';
      let year = parts[2];
      if (year.length === 2) year = '20' + year; // Convert '26' to '2026'
      
      return `${year}-${month}-${day}`;
    }
    
    // Fallback Date parsing
    try {
      const d = new Date(dStr);
      if (!isNaN(d.getTime())) {
        return d.toISOString().split('T')[0];
      }
    } catch (e) {}
    
    return dStr;
  };

  // Normalize FANAM Tasks & Milestones
  // For employees/interns, only include tasks assigned to the logged-in user
  const filteredProjectTasks = isEmployeeView
    ? (wmProjectsTasks || []).filter((t: any) => {
        const assigneeName: string = t.assignee_name || t.assignee?.user?.full_name || '';
        return assigneeName.toLowerCase() === currentUserName.toLowerCase();
      })
    : (wmProjectsTasks || []);

  const wmTasks = filteredProjectTasks.map((t: any) => ({
    id: t.id ? String(t.id) : `wm-${Math.random()}`,
    task: t.title,
    description: t.description || '',
    project: t.project_name || 'FANAM Project',
    assignee: t.assignee_name || (t.assignee?.user?.full_name ?? 'Unassigned'),
    status: t.status || 'not_started',
    dateStr: normalizeDateStr(t.due_date || t.start_date || (t.created_at ? t.created_at.split('T')[0] : '')),
    source: 'fanam',
    eventType: 'task',
    raw: t,
  }));

  // Normalize API Holidays & Events
  const apiHolidayTasks = (holidaysData || []).map((h: any) => ({
    id: `holiday-${h.id}`,
    task: h.name,
    description: h.description || (h.event_type === 'meeting' ? 'Meeting' : h.event_type === 'event' ? 'Company Event' : 'Public Holiday'),
    project: h.event_type === 'meeting' ? 'Meeting' : h.event_type === 'event' ? 'Event' : 'Company Holiday',
    assignee: 'All Employees',
    status: 'completed',
    dateStr: h.date, // YYYY-MM-DD
    source: 'holiday',
    eventType: h.event_type || 'holiday',
    raw: h,
  }));

  // Combine Hardcoded + API Holidays
  const currentYear = currentDate.getFullYear();
  const hardcodedHolidayTasks = HARDCODED_HOLIDAYS.map((h, i) => ({
    id: `hc-holiday-${i}`,
    task: h.name,
    description: 'Public Holiday',
    project: 'Company Holiday',
    assignee: 'All Employees',
    status: 'completed',
    dateStr: `${currentYear}-${h.date}`, // e.g. 2026-01-01
    source: 'holiday',
    eventType: 'holiday',
    raw: h,
  }));

  // Deduplicate holidays & events by key
  const holidayTasksMap = new Map();
  hardcodedHolidayTasks.forEach((h: any) => holidayTasksMap.set(`${h.dateStr}-${h.task}`, h));
  apiHolidayTasks.forEach((h: any) => holidayTasksMap.set(`${h.dateStr}-${h.task}`, h)); // Overwrites hardcoded if same date & name

  const holidayTasks = Array.from(holidayTasksMap.values());

  const allTasks = [...wmTasks, ...holidayTasks];

  const filteredTasks = allTasks.filter((t: any) => {
    // "Unified" tab shows ONLY holidays and events
    if (sourceFilter === 'all') return t.source === 'holiday';
    // "Tasks" tab shows ONLY project tasks
    if (sourceFilter === 'fanam') return t.source === 'fanam';
    return false;
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const todayMonth = () => setCurrentDate(new Date());

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay();

  const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const emptyPrefix = Array.from({ length: firstDayOfWeek }, (_, i) => i);

  return (
    <div className="flex flex-col h-full bg-slate-50/50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-8 py-5 flex-shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Unified Calendar</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Deadlines, ETAs, and milestones for tasks and holidays.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Filter Toggle */}
            <div className="flex items-center bg-slate-100 p-1 rounded-lg">
              <button
                onClick={() => setSourceFilter('all')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  sourceFilter === 'all' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Unified
              </button>
              <button
                onClick={() => setSourceFilter('fanam')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  sourceFilter === 'fanam' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Tasks
              </button>
            </div>

            {/* Leave Policy Overlap Button */}
            <button
              onClick={() => setShowLeavePolicy(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
              title="Open Official Leave Policy Document"
            >
              <FileText size={14} className="text-blue-600" />
              Leave Policy
            </button>

            {isAdminOrManager && (
              <button
                onClick={() => setShowManageHolidays(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                <Plus size={14} />
                Add Events
              </button>
            )}

            <button
              onClick={todayMonth}
              className="px-3 py-1.5 bg-white border border-slate-200 text-xs font-semibold rounded-lg hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
            >
              Today
            </button>
            
            <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs">
              <button onClick={prevMonth} className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-50 rounded cursor-pointer">
                <ChevronLeft size={16} />
              </button>
              <span className="text-xs font-bold px-3 text-slate-800 min-w-[120px] text-center">
                {monthNames[month]} {year}
              </span>
              <button onClick={nextMonth} className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-50 rounded cursor-pointer">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid area — flexible fill */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        {isLoading ? (
          <div className="flex items-center justify-center h-64"><Spinner className="w-8 h-8" /></div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col mb-8">
            {/* Day of Week Headers */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/90 text-center text-xs font-bold text-slate-500 py-3">
              <div>SUN</div>
              <div>MON</div>
              <div>TUE</div>
              <div>WED</div>
              <div>THU</div>
              <div>FRI</div>
              <div>SAT</div>
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {emptyPrefix.map((_, i) => (
                <div key={`empty-${i}`} className="bg-slate-50/40 min-h-[120px] p-2" />
              ))}

              {daysArray.map((day) => {
                const dayStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                
                const dayTasks = filteredTasks.filter((t: any) => {
                  if (!t.dateStr) return false;
                  return t.dateStr.includes(dayStr);
                });

                const isToday = new Date().toDateString() === new Date(year, month, day).toDateString();
                const hasHoliday = dayTasks.some((t: any) => t.source === 'holiday' && (t.eventType === 'holiday' || !t.eventType));
                const hasMeetingOrEvent = dayTasks.some((t: any) => t.source === 'holiday' && (t.eventType === 'meeting' || t.eventType === 'event'));

                let dayCellClasses = 'bg-white hover:bg-slate-50/50 transition-colors';
                if (hasHoliday) {
                  dayCellClasses = 'bg-sky-50/40 border-l-2 border-sky-400';
                } else if (hasMeetingOrEvent) {
                  dayCellClasses = 'bg-orange-50/40 border-l-2 border-orange-400';
                } else if (isToday) {
                  dayCellClasses = 'bg-blue-50/30';
                }

                const MAX_VISIBLE_ITEMS = 3;
                const visibleTasks = dayTasks.slice(0, MAX_VISIBLE_ITEMS);
                const overflowCount = dayTasks.length - MAX_VISIBLE_ITEMS;

                return (
                  <div key={day} className={`p-2 sm:p-2.5 flex flex-col min-h-[125px] ${dayCellClasses}`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span
                        className={`text-xs font-bold ${
                          isToday
                            ? 'w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs'
                            : hasHoliday 
                            ? 'text-sky-900 font-bold' 
                            : hasMeetingOrEvent 
                            ? 'text-orange-900 font-bold' 
                            : 'text-slate-700'
                        }`}
                      >
                        {day}
                      </span>
                      {hasHoliday && <span className="text-[10px] text-sky-600 font-semibold">Holiday</span>}
                      {!hasHoliday && hasMeetingOrEvent && <span className="text-[10px] text-orange-600 font-semibold">Event</span>}
                      {dayTasks.length > 0 && !hasHoliday && !hasMeetingOrEvent && (
                        <span className="text-[10px] font-medium text-slate-400">
                          {dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 space-y-1">
                      {visibleTasks.map((t: any, idx: number) => {
                        const isHoliday = t.source === 'holiday' && (t.eventType === 'holiday' || !t.eventType);
                        const isMeetingOrEvent = t.source === 'holiday' && (t.eventType === 'meeting' || t.eventType === 'event');

                        let badgeColor = 'bg-blue-50 text-blue-700 border border-blue-200/80 hover:bg-blue-100 hover:border-blue-300';

                        if (isHoliday) {
                          badgeColor = 'bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100';
                        } else if (isMeetingOrEvent) {
                          badgeColor = 'bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100';
                        }

                        return (
                          <div
                            key={idx}
                            onClick={() => setSelectedTask(t)}
                            className={`px-2 py-1 rounded-md text-[11px] truncate font-medium cursor-pointer transition-all ${badgeColor}`}
                            title={`${t.task} (${t.eventType || t.project || 'task'})`}
                          >
                            {t.task}
                          </div>
                        );
                      })}

                      {overflowCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedDayOverview({ day, dateStr: dayStr, tasks: dayTasks })}
                          className="w-full text-left px-2 py-0.5 text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors"
                        >
                          +{overflowCount} more
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Day Overview Modal for +N more items */}
      {selectedDayOverview && (
        <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {monthNames[month]} {selectedDayOverview.day}, {year}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedDayOverview.tasks.length} {selectedDayOverview.tasks.length === 1 ? 'item' : 'items'} scheduled
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDayOverview(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
              {selectedDayOverview.tasks.map((t: any, idx: number) => {
                const isHoliday = t.source === 'holiday' && (t.eventType === 'holiday' || !t.eventType);
                const isMeetingOrEvent = t.source === 'holiday' && (t.eventType === 'meeting' || t.eventType === 'event');

                return (
                  <div
                    key={idx}
                    onClick={() => {
                      setSelectedTask(t);
                    }}
                    className="p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 group-hover:text-blue-700">
                        {t.task}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                        isHoliday
                          ? 'bg-sky-100 text-sky-800'
                          : isMeetingOrEvent
                          ? 'bg-orange-100 text-orange-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {isHoliday ? 'Holiday' : isMeetingOrEvent ? (t.eventType || 'Event') : (t.project || 'Task')}
                      </span>
                    </div>
                    {t.description && (
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{t.description}</p>
                    )}
                    <div className="flex items-center gap-3 mt-2 text-[10px] text-slate-400">
                      <span>Assignee: {t.assignee}</span>
                      {t.status && <span>• Status: {t.status}</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedDayOverview(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task / Event Drawer overlay */}
      {selectedTask && (
        <div className="fixed inset-0 bg-slate-900/20 backdrop-blur-xs flex justify-end z-50">
          <div className="w-full max-w-md bg-white h-full shadow-2xl p-6 flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200">
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  selectedTask.source === 'holiday' && selectedTask.eventType === 'meeting'
                    ? 'bg-orange-100 text-orange-800'
                    : selectedTask.source === 'holiday' && selectedTask.eventType === 'event'
                    ? 'bg-amber-100 text-amber-800'
                    : selectedTask.source === 'holiday'
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-blue-50 text-blue-600'
                }`}>
                  {selectedTask.source === 'holiday' 
                    ? selectedTask.eventType === 'meeting' ? 'Meeting' : selectedTask.eventType === 'event' ? 'Company Event' : 'Holiday'
                    : 'FANAM Task'}
                </span>
                <button onClick={() => setSelectedTask(null)} className="text-slate-400 hover:text-slate-600 text-sm font-semibold cursor-pointer">✕ Close</button>
              </div>

              <h2 className="text-lg font-bold text-slate-900 mb-2">{selectedTask.task}</h2>
              <p className="text-xs text-slate-500 mb-6">{selectedTask.description || 'No description provided.'}</p>

              <div className="space-y-4 text-xs">
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-400 font-medium">Category</span>
                  <span className="text-slate-800 font-bold capitalize">{selectedTask.eventType || selectedTask.project}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-400 font-medium">Scope</span>
                  <span className="text-slate-800 font-semibold">{selectedTask.assignee}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-400 font-medium">Date</span>
                  <span className="text-blue-600 font-bold">{selectedTask.dateStr || '-'}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedTask(null)}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-all shadow-sm mt-8 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Add Events & Holidays Drawer overlay */}
      {showManageHolidays && isAdminOrManager && (
        <div className="fixed inset-0 bg-slate-900/20 backdrop-blur-xs flex justify-end z-50">
          <div className="w-full max-w-md bg-white h-full shadow-2xl p-6 flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200">
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-slate-100 text-slate-700 rounded-md">
                    <CalendarIcon size={16} />
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">Add Events & Holidays</h2>
                </div>
                <button onClick={() => setShowManageHolidays(false)} className="text-slate-400 hover:text-slate-600 text-sm font-semibold cursor-pointer">✕ Close</button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6">
                <h3 className="text-sm font-bold text-slate-800 mb-3">Add New Event / Holiday</h3>
                <div className="space-y-3">
                  {/* Event Type Selector */}
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 block">Event Category</label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setNewEventType('holiday')}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center justify-center ${
                          newEventType === 'holiday'
                            ? 'bg-sky-50 text-sky-700 border-sky-300 ring-2 ring-sky-200 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Holiday
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewEventType('meeting')}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center justify-center ${
                          newEventType === 'meeting'
                            ? 'bg-orange-50 text-orange-700 border-orange-300 ring-2 ring-orange-200 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Meeting
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewEventType('event')}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center justify-center ${
                          newEventType === 'event'
                            ? 'bg-amber-50 text-amber-700 border-amber-300 ring-2 ring-amber-200 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Event
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      {newEventType === 'holiday' ? 'Color on calendar: Sky Blue' : 'Color on calendar: Orange'}
                    </p>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1 block">
                      {newEventType === 'holiday' ? 'Holiday Name' : newEventType === 'meeting' ? 'Meeting Title' : 'Event Name'}
                    </label>
                    <input 
                      type="text" 
                      value={newHolidayName}
                      onChange={e => setNewHolidayName(e.target.value)}
                      placeholder={newEventType === 'holiday' ? 'e.g. Diwali' : newEventType === 'meeting' ? 'e.g. Client Review Meeting' : 'e.g. Annual Team Townhall'}
                      className="w-full text-sm bg-white border border-slate-200 text-slate-900 rounded-lg p-2 focus:ring-blue-500 focus:border-blue-500" 
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1 block">Date</label>
                    <input 
                      type="date" 
                      value={newHolidayDate}
                      onChange={e => setNewHolidayDate(e.target.value)}
                      className="w-full text-sm bg-white border border-slate-200 text-slate-900 rounded-lg p-2 focus:ring-blue-500 focus:border-blue-500" 
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1 block">Description (Optional)</label>
                    <input 
                      type="text" 
                      value={newEventDescription}
                      onChange={e => setNewEventDescription(e.target.value)}
                      placeholder="Optional notes or details"
                      className="w-full text-sm bg-white border border-slate-200 text-slate-900 rounded-lg p-2 focus:ring-blue-500 focus:border-blue-500" 
                    />
                  </div>
                  <button 
                    onClick={() => {
                      if (newHolidayName && newHolidayDate) {
                        createHolidayMutation.mutate({ 
                          name: newHolidayName, 
                          date: newHolidayDate,
                          event_type: newEventType,
                          description: newEventDescription
                        });
                      }
                    }}
                    disabled={!newHolidayName || !newHolidayDate || createHolidayMutation.isPending}
                    className={`w-full py-2 text-white font-semibold text-sm rounded-lg flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-2xs transition-colors ${
                      newEventType === 'holiday' ? 'bg-sky-600 hover:bg-sky-700' : 'bg-orange-600 hover:bg-orange-700'
                    }`}
                  >
                    <Plus size={16} /> Add {newEventType === 'holiday' ? 'Holiday' : newEventType === 'meeting' ? 'Meeting' : 'Event'}
                  </button>
                </div>
              </div>

              <h3 className="text-sm font-bold text-slate-800 mb-2">Configured Events & Holidays ({currentDate.getFullYear()})</h3>
              <p className="text-[11px] text-slate-500 mb-3">Custom events and company holidays appear directly in the unified calendar.</p>
              
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {holidaysData?.map((h: any) => {
                  const isHoli = (h.event_type || 'holiday') === 'holiday';
                  return (
                    <div key={h.id} className={`flex items-center justify-between bg-white border p-3 rounded-lg shadow-2xs ${
                      isHoli ? 'border-sky-200' : 'border-orange-200'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${isHoli ? 'bg-sky-500' : 'bg-orange-500'}`} />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">{h.name}</span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded capitalize ${
                              isHoli ? 'bg-sky-100 text-sky-800' : 'bg-orange-100 text-orange-800'
                            }`}>
                              {h.event_type || 'holiday'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500">{new Date(h.date).toDateString()}</div>
                          {h.description && <div className="text-[11px] text-slate-400 mt-0.5">{h.description}</div>}
                        </div>
                      </div>
                      <button 
                        onClick={() => deleteHolidayMutation.mutate(h.id)}
                        disabled={deleteHolidayMutation.isPending}
                        className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                        title="Delete Event"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })}
                {(!holidaysData || holidaysData.length === 0) && (
                  <div className="text-center text-slate-500 text-sm py-4 italic bg-slate-50 rounded-lg border border-dashed border-slate-200">
                    No custom events configured yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Leave Policy Document Overlapping Modal */}
      <LeavePolicyView 
        isOpen={showLeavePolicy} 
        onClose={() => setShowLeavePolicy(false)} 
      />
    </div>
  );
}
