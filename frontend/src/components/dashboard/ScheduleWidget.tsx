import { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { 
  CalendarClock, 
  MoreHorizontal, 
  Video, 
  MapPin, 
  Calendar as CalendarIcon, 
  Plus, 
  Download, 
  RefreshCw,
  Zap,
  Copy,
  Check,
  ExternalLink,
  Users,
  Trash2,
  Clock,
  Radio
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { meetingApi } from '../../services/api';
import { cn } from '../../utils';
import { ScheduleMeetingModal } from './ScheduleMeetingModal';

export interface ScheduleItem {
  id: string | number;
  title: string;
  date: string;
  start_time?: string;
  end_time?: string;
  time: string;
  duration_mins?: number;
  platform: string;
  meeting_link?: string;
  location?: string;
  colorScheme?: 'sky' | 'emerald' | 'amber' | 'indigo';
  outlook_url?: string;
  google_calendar_url?: string;
  organizer_name?: string;
  organizer_email?: string;
  is_organizer?: boolean;
  is_attendee?: boolean;
  my_status?: 'host' | 'attendee' | 'other';
  attendees?: any[];
}

interface ScheduleWidgetProps {
  className?: string;
}

// Helper: Strip repetitive platform suffixes from title
function sanitizeMeetingTitle(title: string): string {
  if (!title) return 'Untitled Meeting';
  return title
    .replace(/\s*[–-]\s*Microsoft Teams\s*$/i, '')
    .replace(/\s*[–-]\s*Client's Office\s*$/i, '')
    .replace(/\s*[–-]\s*In-Person\s*$/i, '')
    .replace(/\s*[–-]\s*Outlook Event\s*$/i, '')
    .trim();
}

// Helper: Calculate live status relative to current time
function getMeetingStatus(startIso?: string, endIso?: string): 'live' | 'upcoming' | 'past' {
  if (!startIso) return 'upcoming';
  const start = new Date(startIso);
  if (isNaN(start.getTime())) return 'upcoming';
  const end = endIso ? new Date(endIso) : new Date(start.getTime() + 45 * 60000);
  const now = new Date();

  if (now >= start && now <= end) return 'live';
  if (now > end) return 'past';
  return 'upcoming';
}

export function ScheduleWidget({ className }: ScheduleWidgetProps) {
  const { orgId, user } = useAuthStore();
  const queryClient = useQueryClient();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const [activeItemMenuId, setActiveItemMenuId] = useState<string | number | null>(null);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);
  const [isStartingQuickTeams, setIsStartingQuickTeams] = useState(false);
  const [filterScope, setFilterScope] = useState<'my' | 'all'>('my');

  const headerMenuRef = useRef<HTMLDivElement>(null);
  const itemMenuRef = useRef<HTMLDivElement>(null);

  // Close menus on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setIsHeaderMenuOpen(false);
      }
      if (itemMenuRef.current && !itemMenuRef.current.contains(e.target as Node)) {
        setActiveItemMenuId(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleCopyTeamsLink = (id: string | number, link?: string) => {
    if (!link) return;
    navigator.clipboard.writeText(link);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleQuickTeams = async () => {
    setIsStartingQuickTeams(true);
    try {
      const res = await meetingApi.quickTeamsMeeting();
      if (res.data?.meeting_link) {
        window.open(res.data.meeting_link, '_blank', 'noopener,noreferrer');
      }
      queryClient.invalidateQueries({ queryKey: ['meetings', orgId] });
    } catch {
      window.open('https://teams.microsoft.com', '_blank', 'noopener,noreferrer');
    } finally {
      setIsStartingQuickTeams(false);
    }
  };

  // Delete / Cancel Meeting Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await meetingApi.delete(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings', orgId] });
      setActiveItemMenuId(null);
    },
  });

  // 1. Fetch meetings from Backend
  const { data: apiMeetings, isFetching, refetch } = useQuery({
    queryKey: ['meetings', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      try {
        const res = await meetingApi.list();
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    staleTime: 1000 * 30, // 30s stale time
    refetchInterval: 1000 * 60, // Background polling fallback
  });

  // 2. Real-Time WebSocket Connection
  useEffect(() => {
    if (!orgId) return;

    let socket: WebSocket | null = null;
    let pingInterval: any = null;

    try {
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsHost = window.location.hostname;
      const isRemote = wsHost !== 'localhost' && wsHost !== '127.0.0.1';
      const defaultPort = isRemote ? '8050' : '8000';
      const wsPort = import.meta.env.VITE_BACKEND_PORT || defaultPort;
      const wsUrl = `${wsProtocol}//${wsHost}:${wsPort}/api/v1/meetings/ws/${orgId}`;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        setIsLiveConnected(true);
        pingInterval = setInterval(() => {
          if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send('ping');
          }
        }, 25000);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'MEETING_CREATED' || data.type === 'MEETING_UPDATED' || data.type === 'MEETING_DELETED') {
            queryClient.invalidateQueries({ queryKey: ['meetings', orgId] });
          }
        } catch {
          // non-json message (e.g. pong)
        }
      };

      socket.onclose = () => {
        setIsLiveConnected(false);
        if (pingInterval) clearInterval(pingInterval);
      };

      socket.onerror = () => {
        setIsLiveConnected(false);
      };
    } catch {
      setIsLiveConnected(false);
    }

    return () => {
      if (pingInterval) clearInterval(pingInterval);
      if (socket) {
        if (socket.readyState === WebSocket.CONNECTING) {
          socket.onopen = () => socket.close();
        } else {
          socket.close();
        }
      }
    };
  }, [orgId, queryClient]);

  // 3. Format meetings into display items with attendee and organizer metadata
  const scheduleItems: ScheduleItem[] = useMemo(() => {
    if (!apiMeetings || apiMeetings.length === 0) {
      return [];
    }

    const currEmail = user?.email?.toLowerCase().trim();
    const currId = user?.id;

    return apiMeetings.map((m: any) => {
      const startDt = new Date(m.start_time);
      const endDt = m.end_time ? new Date(m.end_time) : new Date(startDt.getTime() + 45 * 60000);
      const isDateValid = !isNaN(startDt.getTime());

      // Format time as "9:00 AM" or "4:00 PM"
      let timeStr = '10:00 AM';
      let durationMins = 45;
      if (isDateValid) {
        timeStr = startDt.toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });
        if (!isNaN(endDt.getTime())) {
          durationMins = Math.max(15, Math.round((endDt.getTime() - startDt.getTime()) / 60000));
        }
      }

      // Format platform display name
      let platformLabel = 'Microsoft Teams';
      if (m.platform === 'teams') platformLabel = 'Microsoft Teams';
      else if (m.platform === 'outlook') platformLabel = 'Outlook Event';
      else if (m.platform === 'in_person') platformLabel = m.location || "Client's Office";
      else platformLabel = 'Microsoft Teams';

      // Check if current user is organizer or attendee
      const isOrganizer = Boolean(
        m.is_organizer ||
        (currId && m.organizer_id === currId) ||
        (currEmail && m.organizer_email?.toLowerCase().trim() === currEmail)
      );

      const isAttendee = Boolean(
        m.is_attendee ||
        (m.attendees && m.attendees.some((a: any) => {
          if (typeof a === 'string') return a.toLowerCase().trim() === currEmail;
          if (a && typeof a === 'object') {
            const aEmail = (a.email || '').toLowerCase().trim();
            const aUid = a.user_id || a.id;
            return (currEmail && aEmail === currEmail) || (currId && aUid === currId);
          }
          return false;
        }))
      );

      return {
        id: m.id,
        title: sanitizeMeetingTitle(m.title),
        date: isDateValid ? m.start_time : new Date().toISOString(),
        start_time: m.start_time,
        end_time: m.end_time,
        time: timeStr,
        duration_mins: durationMins,
        platform: platformLabel,
        meeting_link: m.meeting_link,
        location: m.location,
        outlook_url: m.outlook_url,
        organizer_name: m.organizer_name,
        organizer_email: m.organizer_email,
        is_organizer: isOrganizer,
        is_attendee: isAttendee,
        my_status: isOrganizer ? 'host' : (isAttendee ? 'attendee' : 'other'),
        attendees: m.attendees || [],
      };
    });
  }, [apiMeetings, user]);

  // Filtered lists for "My Schedule" vs "All Company Events"
  const myItems = useMemo(() => {
    return scheduleItems.filter(item => item.is_organizer || item.is_attendee);
  }, [scheduleItems]);

  const displayedItems = useMemo(() => {
    const list = filterScope === 'my' ? myItems : scheduleItems;
    // Sort items chronologically
    return [...list].sort((a, b) => {
      const ta = new Date(a.start_time || a.date).getTime();
      const tb = new Date(b.start_time || b.date).getTime();
      return ta - tb;
    });
  }, [filterScope, myItems, scheduleItems]);

  // Group items by Date Section (Today, Tomorrow, Later, Past)
  const groupedSections = useMemo(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = `${tomorrow.getFullYear()}-${tomorrow.getMonth()}-${tomorrow.getDate()}`;

    const groups: { [key: string]: { label: string; items: ScheduleItem[]; isToday: boolean } } = {};

    displayedItems.forEach((item) => {
      const d = new Date(item.start_time || item.date);
      const isDateValid = !isNaN(d.getTime());
      const itemKey = isDateValid ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : 'today';

      let groupLabel = 'Today';
      let isToday = false;

      if (!isDateValid || itemKey === todayStr) {
        const monthShort = now.toLocaleString('default', { month: 'short' });
        groupLabel = `Today • ${monthShort} ${now.getDate()}`;
        isToday = true;
      } else if (itemKey === tomorrowStr) {
        const monthShort = tomorrow.toLocaleString('default', { month: 'short' });
        groupLabel = `Tomorrow • ${monthShort} ${tomorrow.getDate()}`;
      } else if (d < now && itemKey !== todayStr) {
        groupLabel = 'Past Meetings';
      } else {
        const weekday = d.toLocaleDateString('default', { weekday: 'short' });
        const monthShort = d.toLocaleString('default', { month: 'short' });
        groupLabel = `${weekday}, ${monthShort} ${d.getDate()}`;
      }

      if (!groups[groupLabel]) {
        groups[groupLabel] = { label: groupLabel, items: [], isToday };
      }
      groups[groupLabel].items.push(item);
    });

    return Object.values(groups);
  }, [displayedItems]);

  const getPlatformIcon = (platform: string) => {
    const p = platform.toLowerCase();
    if (p.includes('teams') || p.includes('meet')) return <Video size={13} className="text-indigo-600 dark:text-indigo-400" />;
    if (p.includes('office') || p.includes('person') || p.includes('client')) {
      return <MapPin size={13} className="text-amber-600 dark:text-amber-400" />;
    }
    return <CalendarIcon size={13} className="text-blue-600 dark:text-blue-400" />;
  };

  return (
    <>
      <div
        className={cn(
          "bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-sm transition-all flex flex-col min-h-[380px]",
          className
        )}
      >
        {/* Tier 1: Clean Modern Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between flex-shrink-0 bg-white dark:bg-[#131b2e]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-100/60 dark:border-blue-900/40">
              <CalendarClock size={16} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 dark:text-white text-sm tracking-tight">
                  Schedule
                </h3>
                {isLiveConnected && (
                  <span 
                    title="Real-time live sync active" 
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/40 select-none"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Header Action Controls */}
          <div className="flex items-center gap-1.5 relative" ref={headerMenuRef}>
            <button
              type="button"
              onClick={handleQuickTeams}
              disabled={isStartingQuickTeams}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100/80 active:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-lg transition-all border border-indigo-200/60 dark:border-indigo-800/60 shadow-2xs"
              title="Start an Instant Microsoft Teams Meeting (Meet Now)"
            >
              <Zap size={13} className={isStartingQuickTeams ? "animate-spin text-indigo-600" : "text-indigo-600 dark:text-indigo-400 fill-indigo-600 dark:fill-indigo-400"} />
              <span className="hidden sm:inline">Meet Now</span>
            </button>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg transition-all shadow-2xs"
              title="Schedule a new meeting"
            >
              <Plus size={13} />
              <span>Schedule</span>
            </button>

            <button
              type="button"
              onClick={() => setIsHeaderMenuOpen(!isHeaderMenuOpen)}
              title="Schedule options"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <MoreHorizontal size={17} />
            </button>

            {/* Dropdown Menu */}
            {isHeaderMenuOpen && (
              <div className="absolute right-0 top-9 w-56 bg-white dark:bg-[#1a233a] rounded-xl shadow-xl border border-slate-100 dark:border-slate-800 py-1.5 z-40 animate-in fade-in zoom-in-95 duration-150">
                <button
                  type="button"
                  onClick={() => {
                    handleQuickTeams();
                    setIsHeaderMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/50 flex items-center gap-2"
                >
                  <Zap size={14} className="fill-indigo-600 dark:fill-indigo-400" />
                  <span>Instant Teams Call (Meet Now)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(true);
                    setIsHeaderMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                >
                  <Plus size={14} className="text-blue-600" />
                  <span>Schedule Teams Meeting</span>
                </button>
                <a
                  href="https://outlook.office.com/calendar/view/month"
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setIsHeaderMenuOpen(false)}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-[#0078D4] hover:bg-blue-50/60 dark:hover:bg-blue-950/40 flex items-center gap-2"
                >
                  <ExternalLink size={14} className="text-[#0078D4]" />
                  <span>Open Outlook Calendar</span>
                </a>
                <Link
                  to="/calendar"
                  onClick={() => setIsHeaderMenuOpen(false)}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                >
                  <CalendarIcon size={14} className="text-indigo-600" />
                  <span>Open Unified Calendar</span>
                </Link>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    refetch();
                    setIsHeaderMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                >
                  <RefreshCw size={14} className={isFetching ? "animate-spin text-blue-600" : "text-slate-500"} />
                  <span>Refresh Schedule</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Tier 2: Unified Subheader (Tabs + Compact Outlook Account Pill in ONE row) */}
        <div className="px-5 py-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-between gap-2 flex-wrap">
          {/* Segmented Switcher */}
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setFilterScope('my')}
              className={cn(
                "px-2.5 py-1 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5",
                filterScope === 'my'
                  ? "bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              <span>My Schedule</span>
              <span className={cn(
                "px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums",
                filterScope === 'my' 
                  ? "bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200" 
                  : "bg-slate-300/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
              )}>
                {myItems.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setFilterScope('all')}
              className={cn(
                "px-2.5 py-1 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5",
                filterScope === 'all'
                  ? "bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              <span>All Events</span>
              <span className={cn(
                "px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums",
                filterScope === 'all' 
                  ? "bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200" 
                  : "bg-slate-300/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
              )}>
                {scheduleItems.length}
              </span>
            </button>
          </div>

          {/* Integrated Outlook Sync Badge */}
          <a
            href="https://outlook.office.com/calendar/view/month"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#0078D4] dark:hover:text-blue-400 bg-white dark:bg-slate-800/80 hover:bg-blue-50/50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-lg transition-all shadow-2xs group shrink-0"
            title={`Connected: ${user?.email || 'Outlook Calendar'} - Open Microsoft Outlook Calendar`}
          >
            <div className="w-3.5 h-3.5 rounded bg-[#0078D4] text-white flex items-center justify-center font-extrabold text-[8px] leading-none shrink-0 shadow-2xs">
              O
            </div>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="truncate max-w-[120px] text-slate-700 dark:text-slate-200 font-medium">
              {user?.email?.split('@')[0] || 'Outlook'}
            </span>
            <ExternalLink size={10} className="text-slate-400 group-hover:text-[#0078D4] transition-colors" />
          </a>
        </div>

        {/* Meeting List or Empty State */}
        <div className="p-0 flex-1 overflow-hidden flex flex-col relative" ref={itemMenuRef}>
          {displayedItems.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center justify-center my-auto">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3 border border-blue-100/60 dark:border-blue-900/40 shadow-xs">
                <CalendarClock size={20} />
              </div>
              <h4 className="text-xs font-bold text-slate-800 dark:text-white">
                No scheduled events
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs mt-1 mb-4 leading-relaxed">
                You have no upcoming meetings for <span className="font-semibold text-slate-700 dark:text-slate-300">{user?.email}</span>.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(true)}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <Plus size={13} />
                  <span>Schedule Meeting</span>
                </button>
                {filterScope === 'my' && scheduleItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilterScope('all')}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    View All ({scheduleItems.length})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-y-auto max-h-[380px] custom-scrollbar flex-1 divide-y divide-slate-100 dark:divide-slate-800/80">
              {groupedSections.map((group) => (
                <div key={group.label} className="pt-2 pb-1">
                  {/* Date Section Header */}
                  <div className="px-5 py-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
                    <span className="flex items-center gap-1.5">
                      {group.isToday && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
                      <span>{group.label}</span>
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 lowercase">
                      {group.items.length} {group.items.length === 1 ? 'event' : 'events'}
                    </span>
                  </div>

                  {/* List of items in this date group */}
                  <ul className="divide-y divide-slate-100/70 dark:divide-slate-800/50">
                    {group.items.map((item) => {
                      const status = getMeetingStatus(item.start_time, item.end_time);
                      const isLive = status === 'live';
                      const isPast = status === 'past';
                      const isTeams = (item.platform || '').toLowerCase().includes('teams');

                      const attendeeNames = item.attendees && item.attendees.length > 0
                        ? item.attendees.map((a: any) => typeof a === 'string' ? a : (a.name || a.email)).join(', ')
                        : '';

                      return (
                        <li
                          key={item.id}
                          className={cn(
                            "px-5 py-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-3 group relative",
                            isPast && "opacity-65"
                          )}
                        >
                          {/* Left: Time & Meeting Overview */}
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            {/* Time Badge Column */}
                            <div className="flex flex-col items-start shrink-0 pt-0.5 w-[68px]">
                              <span className={cn(
                                "text-xs font-bold tabular-nums tracking-tight leading-none",
                                isLive 
                                  ? "text-emerald-600 dark:text-emerald-400 font-extrabold" 
                                  : "text-slate-800 dark:text-slate-200"
                              )}>
                                {item.time}
                              </span>
                              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 mt-1 flex items-center gap-0.5">
                                <Clock size={9} />
                                <span>{item.duration_mins || 45}m</span>
                              </span>
                            </div>

                            {/* Meeting Title & Meta */}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h4 
                                  className={cn(
                                    "text-xs font-bold tracking-tight leading-snug truncate max-w-full transition-colors",
                                    isLive ? "text-emerald-900 dark:text-emerald-300" : "text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400"
                                  )}
                                  title={item.title}
                                >
                                  {item.title}
                                </h4>

                                {isLive && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 animate-pulse">
                                    <Radio size={9} />
                                    <span>LIVE</span>
                                  </span>
                                )}

                                {item.is_organizer ? (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/50">
                                    Host
                                  </span>
                                ) : item.is_attendee ? (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/50">
                                    Attending
                                  </span>
                                ) : null}
                              </div>

                              {/* Platform & Attendees row */}
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1 flex-wrap">
                                <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 truncate">
                                  {getPlatformIcon(item.platform)}
                                  <span>{item.platform}</span>
                                </span>

                                {item.organizer_name && !item.is_organizer && (
                                  <>
                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                    <span className="text-slate-400 dark:text-slate-500 text-[10px] truncate">
                                      By {item.organizer_name}
                                    </span>
                                  </>
                                )}

                                {item.attendees && item.attendees.length > 0 && (
                                  <>
                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                    <span 
                                      className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded-md cursor-help"
                                      title={`Attendees: ${attendeeNames}`}
                                    >
                                      <Users size={10} className="text-slate-400" />
                                      <span>{item.attendees.length}</span>
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right: Direct Join CTA & Quick Actions Menu */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {/* Primary Join Button */}
                            {item.meeting_link && !isPast && (
                              <a
                                href={item.meeting_link}
                                target="_blank"
                                rel="noreferrer"
                                className={cn(
                                  "px-2.5 py-1 text-xs font-semibold rounded-lg transition-all inline-flex items-center gap-1 shadow-2xs",
                                  isLive 
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white animate-bounce-subtle" 
                                    : "bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60 border border-indigo-200/60 dark:border-indigo-800/60"
                                )}
                                title={isTeams ? "Join Microsoft Teams Meeting" : "Join Meeting"}
                              >
                                <Video size={12} className={isLive ? "text-white" : "text-indigo-600 dark:text-indigo-400"} />
                                <span>Join</span>
                              </a>
                            )}

                            {/* Copy Link Button */}
                            {item.meeting_link && (
                              <button
                                type="button"
                                onClick={() => handleCopyTeamsLink(item.id, item.meeting_link)}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors"
                                title={copiedId === item.id ? "Copied meeting link!" : "Copy Meeting Link"}
                              >
                                {copiedId === item.id ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                              </button>
                            )}

                            {/* Secondary Actions Dropdown */}
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => setActiveItemMenuId(activeItemMenuId === item.id ? null : item.id)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                                title="More options"
                              >
                                <MoreHorizontal size={15} />
                              </button>

                              {activeItemMenuId === item.id && (
                                <div className="absolute right-0 top-8 w-48 bg-white dark:bg-[#1a233a] rounded-xl shadow-xl border border-slate-100 dark:border-slate-800 py-1.5 z-40 animate-in fade-in zoom-in-95 duration-150">
                                  {item.outlook_url && (
                                    <a
                                      href={item.outlook_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={() => setActiveItemMenuId(null)}
                                      className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                                    >
                                      <CalendarIcon size={13} className="text-[#0078D4]" />
                                      <span>Add to Outlook</span>
                                    </a>
                                  )}

                                  {typeof item.id === 'number' && (
                                    <a
                                      href={meetingApi.getIcsUrl(item.id)}
                                      download={`meeting_${item.id}.ics`}
                                      onClick={() => setActiveItemMenuId(null)}
                                      className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                                    >
                                      <Download size={13} className="text-emerald-600" />
                                      <span>Download .ics Invite</span>
                                    </a>
                                  )}

                                  {typeof item.id === 'number' && item.is_organizer && (
                                    <>
                                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (window.confirm('Are you sure you want to cancel this meeting?')) {
                                            deleteMutation.mutate(item.id as number);
                                          }
                                        }}
                                        className="w-full text-left px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2"
                                      >
                                        <Trash2 size={13} />
                                        <span>Cancel Meeting</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Schedule Meeting Modal */}
      <ScheduleMeetingModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
}

export default ScheduleWidget;
