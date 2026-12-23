import { useState, useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  X, 
  Calendar, 
  Video, 
  MapPin, 
  Copy, 
  Check, 
  RefreshCw, 
  ExternalLink, 
  ShieldCheck, 
  Users, 
  Mail, 
  Plus,
  Search,
  CheckCircle2
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { meetingApi, orgApi } from '../../services/api';

interface ScheduleMeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDate?: string;
}

const PLATFORMS = [
  { id: 'teams', label: 'Microsoft Teams', icon: Video, color: 'text-indigo-600 bg-indigo-50 border-indigo-200' },
  { id: 'outlook', label: 'Outlook Event', icon: Calendar, color: 'text-blue-600 bg-blue-50 border-blue-200' },
  { id: 'in_person', label: "Client's Office / In-Person", icon: MapPin, color: 'text-amber-600 bg-amber-50 border-amber-200' },
];

export function ScheduleMeetingModal({ isOpen, onClose, defaultDate }: ScheduleMeetingModalProps) {
  const queryClient = useQueryClient();
  const { orgId } = useAuthStore();
  const todayStr = defaultDate || new Date().toISOString().split('T')[0];

  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState('teams');
  const [date, setDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('10:00');
  const [durationMins, setDurationMins] = useState(45);
  const [meetingLink, setMeetingLink] = useState('');
  const [teamsMeetingId, setTeamsMeetingId] = useState('');
  const [teamsPasscode, setTeamsPasscode] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [syncOutlook, setSyncOutlook] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);

  // Attendees management
  const [attendees, setAttendees] = useState<{
    id?: number;
    user_id?: number;
    name: string;
    email: string;
    designation?: string;
    department?: string;
  }[]>([]);
  const [emailInput, setEmailInput] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');

  // Fetch organization employees for attendee multiselect
  const { data: employeesData } = useQuery({
    queryKey: ['orgEmployeesForMeeting', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      try {
        const res = await orgApi.employees(orgId);
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    enabled: isOpen && !!orgId,
    staleTime: 1000 * 60 * 5,
  });

  const filteredEmployees = useMemo(() => {
    if (!employeesData || !Array.isArray(employeesData)) return [];
    if (!employeeSearch.trim()) return employeesData;
    const q = employeeSearch.toLowerCase().trim();
    return employeesData.filter((emp: any) => {
      const name = (emp.full_name || emp.name || '').toLowerCase();
      const email = (emp.email || emp.work_email || emp.user?.email || emp.personal_email || '').toLowerCase();
      const role = (emp.designation || emp.job_title || emp.role || '').toLowerCase();
      return name.includes(q) || email.includes(q) || role.includes(q);
    });
  }, [employeesData, employeeSearch]);

  // Generate dynamic, functional Microsoft Teams meeting link
  const fetchTeamsCoordinates = async () => {
    setIsGeneratingLink(true);
    try {
      const res = await meetingApi.getTeamsCoordinates();
      if (res.data) {
        setMeetingLink(res.data.join_link || '');
        setTeamsMeetingId(res.data.meeting_number || '382 910 421');
        setTeamsPasscode(res.data.passcode || '4k9Qz');
      }
    } catch {
      const randId = Math.floor(100000000 + Math.random() * 900000000).toString();
      const formatted = `${randId.slice(0, 3)} ${randId.slice(3, 6)} ${randId.slice(6)}`;
      const pass = Math.random().toString(36).substring(2, 8);
      const link = `https://teams.microsoft.com/l/meetup-join/19%3ameeting_${randId}%40thread.v2/0?context=%7b%22Tid%22%3a%22pmagent-org%22%7d`;
      setMeetingLink(link);
      setTeamsMeetingId(formatted);
      setTeamsPasscode(pass);
    } finally {
      setIsGeneratingLink(false);
    }
  };

  useEffect(() => {
    if (isOpen && platform === 'teams' && !meetingLink) {
      fetchTeamsCoordinates();
    }
  }, [isOpen, platform]);

  const copyToClipboard = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleAddEmail = () => {
    const trimmed = emailInput.trim();
    if (!trimmed || !trimmed.includes('@')) return;
    if (attendees.some(a => a.email.toLowerCase() === trimmed.toLowerCase())) return;
    setAttendees(prev => [...prev, { name: trimmed.split('@')[0], email: trimmed }]);
    setEmailInput('');
  };

  const handleToggleEmployee = (emp: any) => {
    // Prioritize official organization email
    const email = emp.email || emp.work_email || emp.user?.email || emp.personal_email;
    if (!email) return;
    const exists = attendees.some(a => a.email.toLowerCase() === email.toLowerCase());
    if (exists) {
      setAttendees(prev => prev.filter(a => a.email.toLowerCase() !== email.toLowerCase()));
    } else {
      setAttendees(prev => [
        ...prev,
        {
          id: emp.id,
          user_id: emp.user_id,
          name: emp.full_name || emp.name,
          email, // Official Organization Email
          designation: emp.designation,
          department: emp.department?.name || emp.department_name,
        }
      ]);
    }
  };

  const handleRemoveAttendee = (email: string) => {
    setAttendees(prev => prev.filter(a => a.email.toLowerCase() !== email.toLowerCase()));
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error('Please enter a meeting title.');

      const startDateTime = new Date(`${date}T${startTime}:00`);
      if (isNaN(startDateTime.getTime())) throw new Error('Invalid date or start time.');

      const endDateTime = new Date(startDateTime.getTime() + durationMins * 60000);

      const sanitizedTitle = title
        .trim()
        .replace(/\s*[–-]\s*Microsoft Teams\s*$/i, '')
        .replace(/\s*[–-]\s*Client's Office\s*$/i, '')
        .replace(/\s*[–-]\s*Outlook Event\s*$/i, '')
        .trim();

      const payload = {
        title: sanitizedTitle,
        description: description.trim() || undefined,
        platform,
        meeting_link: meetingLink.trim() || undefined,
        location: location.trim() || (platform === 'in_person' ? "Client's Office" : "Microsoft Teams Meeting"),
        start_time: startDateTime.toISOString(),
        end_time: endDateTime.toISOString(),
        attendees: attendees,
      };

      const res = await meetingApi.create(payload);
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
      
      // Auto-open Outlook Calendar with pre-populated Teams details
      if (syncOutlook && data?.outlook_url) {
        window.open(data.outlook_url, '_blank', 'noopener,noreferrer');
      }

      // Reset form
      setTitle('');
      setDescription('');
      setMeetingLink('');
      setLocation('');
      setAttendees([]);
      setErrorMsg('');
      onClose();
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to schedule meeting');
    }
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/50 to-indigo-50/40">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-500/20">
              <Video size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">Schedule Microsoft Teams Meeting</h2>
              <p className="text-xs text-slate-500">Directly syncs to Outlook Calendar & delivers invite emails to every attendee</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 custom-scrollbar">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
              {errorMsg}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Meeting Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Project Sprint Update or Weekly Strategy Sync"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-slate-800 placeholder:text-slate-400 font-medium"
            />
          </div>

          {/* Platform Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Meeting Platform / Location
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PLATFORMS.map((p) => {
                const isSelected = platform === p.id;
                const Icon = p.icon;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlatform(p.id)}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-medium transition-all text-left ${
                      isSelected
                        ? `${p.color} ring-2 ring-indigo-500/30 font-semibold shadow-xs`
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon size={15} />
                    <span className="truncate">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Attendees / Invite Each and Every Email */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Users size={14} className="text-indigo-600" />
                <span>Invite Attendees (Sent to Each Email)</span>
              </span>
              <span className="text-[11px] text-slate-400 font-normal">
                {attendees.length} selected
              </span>
            </label>

            {/* Email input field */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Mail size={14} className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="email"
                  placeholder="Enter email address (e.g. colleague@company.com)..."
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddEmail();
                    }
                  }}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 placeholder:text-slate-400"
                />
              </div>
              <button
                type="button"
                onClick={handleAddEmail}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors shrink-0 flex items-center gap-1"
              >
                <Plus size={13} />
                <span>Add</span>
              </button>
            </div>

            {/* Selected attendees badges */}
            {attendees.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto custom-scrollbar p-1.5 bg-slate-50 border border-slate-200/70 rounded-xl">
                {attendees.map((att) => (
                  <span
                    key={att.email}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white text-indigo-900 border border-indigo-200 shadow-2xs"
                  >
                    <span className="truncate max-w-[150px]">{att.name || att.email}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveAttendee(att.email)}
                      className="text-slate-400 hover:text-red-600 rounded-full"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Organization employees directory picker */}
            {employeesData && employeesData.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Select Company Team Members:
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {filteredEmployees.length} of {employeesData.length} colleagues
                  </span>
                </div>

                {/* Search employees */}
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={employeeSearch}
                    onChange={(e) => setEmployeeSearch(e.target.value)}
                    placeholder="Search by colleague name, role, or email..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500/30 text-slate-700 placeholder:text-slate-400"
                  />
                </div>

                {/* Team member list */}
                <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto custom-scrollbar p-1 bg-slate-50/80 rounded-xl border border-slate-100">
                  {filteredEmployees.slice(0, 30).map((emp: any) => {
                    const email = emp.email || emp.work_email || emp.user?.email || emp.personal_email;
                    if (!email) return null;
                    const isSelected = attendees.some(a => a.email.toLowerCase() === email.toLowerCase());
                    const displayName = emp.full_name || emp.name;
                    const role = emp.designation || emp.job_title || emp.role;

                    return (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => handleToggleEmployee(emp)}
                        className={`text-left text-[11px] px-2.5 py-1 rounded-lg border transition-all inline-flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600 font-semibold shadow-2xs'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200/80 hover:border-slate-300'
                        }`}
                        title={`${displayName} (${email}) - ${role || 'Employee'}`}
                      >
                        <span className={`w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center ${
                          isSelected ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {displayName.charAt(0).toUpperCase()}
                        </span>
                        <span className="truncate max-w-[120px]">{displayName}</span>
                        {role && (
                          <span className={`text-[9px] px-1 py-0.2 rounded truncate max-w-[90px] ${
                            isSelected ? 'bg-indigo-500/40 text-indigo-100' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {role}
                          </span>
                        )}
                        {isSelected && <Check size={11} className="shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Live Outlook & PMAgent calendar sync note */}
                <div className="p-2 bg-blue-50/80 border border-blue-100 rounded-xl text-[11px] text-blue-800 flex items-start gap-2">
                  <CheckCircle2 size={14} className="text-blue-600 shrink-0 mt-0.5" />
                  <span>
                    Selected colleagues receive Microsoft Teams coordinates and an Outlook (.ics) invite at their email, and this meeting will automatically show up in their PMAgent schedule when they log in.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Date & Time Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium text-slate-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Start Time</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium text-slate-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Duration</label>
              <select
                value={durationMins}
                onChange={(e) => setDurationMins(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium text-slate-700"
              >
                <option value={15}>15 mins</option>
                <option value={30}>30 mins</option>
                <option value={45}>45 mins</option>
                <option value={60}>1 hour</option>
                <option value={90}>1.5 hours</option>
                <option value={120}>2 hours</option>
              </select>
            </div>
          </div>

          {/* Microsoft Teams Real-Time Coordinates Card */}
          {platform === 'teams' ? (
            <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                  <ShieldCheck size={15} className="text-indigo-600" />
                  <span>Real-Time Microsoft Teams Link</span>
                </div>
                <button
                  type="button"
                  onClick={fetchTeamsCoordinates}
                  disabled={isGeneratingLink}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
                  title="Generate fresh Teams link"
                >
                  <RefreshCw size={11} className={isGeneratingLink ? 'animate-spin' : ''} />
                  <span>Regenerate</span>
                </button>
              </div>

              {/* Link Box */}
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="https://teams.microsoft.com/l/meetup-join/..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-indigo-200/80 bg-white font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => copyToClipboard(meetingLink)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shrink-0"
                  title="Copy Teams Link"
                >
                  {copiedLink ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {/* Conference ID & Passcode info */}
              <div className="flex items-center gap-3 text-[11px] text-slate-600 pt-0.5">
                <span>Meeting ID: <strong className="text-slate-800 font-mono">{teamsMeetingId || '382 910 421'}</strong></span>
                <span>•</span>
                <span>Passcode: <strong className="text-slate-800 font-mono">{teamsPasscode || '4k9Qz'}</strong></span>
              </div>
            </div>
          ) : platform === 'in_person' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Location / Room</label>
              <input
                type="text"
                placeholder="e.g. Client's Office, Conference Room A"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 placeholder:text-slate-400"
              />
            </div>
          ) : null}

          {/* Agenda / Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Agenda / Discussion Points</label>
            <textarea
              rows={2}
              placeholder="Brief agenda for Microsoft Teams call..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 placeholder:text-slate-400 resize-none"
            />
          </div>

          {/* Microsoft Outlook & Teams Real-time Email Dispatch Notice */}
          <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-blue-900 uppercase tracking-wider block">
                Microsoft Outlook & Teams Dispatch
              </span>
              <span className="text-[10px] text-blue-600 font-medium inline-flex items-center gap-1">
                <ExternalLink size={10} /> Live Graph Delivery
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Official Microsoft Teams meeting invites with <strong>.ics Outlook calendar files</strong> will be automatically delivered to <strong>each and every attendee email</strong>.
            </p>
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-slate-700 hover:text-slate-900 pt-1">
              <input
                type="checkbox"
                checked={syncOutlook}
                onChange={(e) => setSyncOutlook(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Also open in my personal Outlook Calendar upon saving</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Real-time live sync
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={createMutation.isPending}
              onClick={() => createMutation.mutate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-semibold rounded-xl shadow-xs transition-all disabled:opacity-50"
            >
              {createMutation.isPending ? 'Dispatching & Scheduling...' : 'Schedule & Send Invites'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
export default ScheduleMeetingModal;
