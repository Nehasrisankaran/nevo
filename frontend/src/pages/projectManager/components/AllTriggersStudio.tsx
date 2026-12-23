import { useState } from 'react';
import { 
  Send, Bell, Calendar, BarChart3, FileText, CheckCircle2, 
  XCircle, Loader2, Sparkles, User, Clock, 
  MessageSquare, Sliders, AlertTriangle, Layers, Award,
  ShieldAlert, Mail, Eye, Copy, Check, Code, Settings
} from 'lucide-react';
import { projectManagerService } from '../../../services/projectManagerService';
import { useAuthStore } from '../../../stores/authStore';

type TriggerStatus = 'idle' | 'loading' | 'success' | 'error';

interface TriggerItem {
  id: string;
  code: string;
  name: string;
  channel: 'teams' | 'email';
  timing: string;
  recipient: string;
  desc: string;
  color: string;
  icon: any;
  action: (params: { recipientEmail: string; forceRecipient: boolean; milestoneYears?: number }) => Promise<any>;
  preview: {
    title: string;
    subject?: string;
    typeBadge: string;
    content: string[];
    banner?: { type: 'attention' | 'warning' | 'success'; text: string };
  };
}

interface AllTriggersStudioProps {
  onActivityTriggered?: () => void;
}

export default function AllTriggersStudio({ onActivityTriggered }: AllTriggersStudioProps) {
  const [channelFilter, setChannelFilter] = useState<'all' | 'teams' | 'email'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetEmail, setTargetEmail] = useState('Nehasri@fanamdigital.com');
  const [forceDelivery, setForceDelivery] = useState(false);
  const [milestoneYears, setMilestoneYears] = useState<number>(3);

  // Per-trigger execution status and result map
  const [statusMap, setStatusMap] = useState<Record<string, TriggerStatus>>({});
  const [resultMap, setResultMap] = useState<Record<string, { ok: boolean; msg: string; detail?: string }>>({});

  // Preview Modal state
  const [activePreview, setActivePreview] = useState<TriggerItem | null>(null);
  const [previewTab, setPreviewTab] = useState<'visual' | 'json'>('visual');
  const [copiedJson, setCopiedJson] = useState(false);

  const quickEmails = [
    'Nehasri@fanamdigital.com',
    'Lakshman@fanamdigital.com',
    'bhavyasri@fanamdigital.com',
    'vinayr@fanamdigital.com'
  ];

  const { user } = useAuthStore();
  const userRole = (user?.role || '').toLowerCase();
  const canManageSchedule = ['admin', 'hr', 'manager', 'super_admin'].includes(userRole);

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleSuccess, setScheduleSuccess] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    morningTimeIst: '10:00',
    unassignedTimeIst: '11:00',
    eveningTimeIst: '17:00',
    eodReportTimeIst: '17:30',
    pmEmail: 'bhavyasri@fanamdigital.com',
    directorsEmail: 'vinayr@fanamdigital.com,srk@fanamdigital.com'
  });

  const istToUtc = (ist: string): string => {
    try {
      const [h, m] = ist.split(':').map(Number);
      let totalMinutes = h * 60 + m - 330;
      if (totalMinutes < 0) totalMinutes += 1440;
      const utcH = Math.floor(totalMinutes / 60) % 24;
      const utcM = totalMinutes % 60;
      return `${String(utcH).padStart(2, '0')}:${String(utcM).padStart(2, '0')}`;
    } catch {
      return ist;
    }
  };

  const handleOpenScheduleModal = async () => {
    setShowScheduleModal(true);
    setScheduleLoading(true);
    setScheduleSuccess(null);
    setScheduleError(null);
    try {
      const res = await projectManagerService.getConfig();
      const cfg = res.data || {};
      setScheduleForm({
        morningTimeIst: cfg.morning_time_ist || '10:00',
        unassignedTimeIst: cfg.pm_report_time_ist || '11:00',
        eveningTimeIst: cfg.evening_time_ist || '17:00',
        eodReportTimeIst: cfg.directors_report_time_ist || '17:30',
        pmEmail: cfg.pm_email || 'bhavyasri@fanamdigital.com',
        directorsEmail: cfg.directors_email || 'vinayr@fanamdigital.com,srk@fanamdigital.com'
      });
    } catch (err: any) {
      console.error('Failed to load schedule config:', err);
    } finally {
      setScheduleLoading(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleSaving(true);
    setScheduleSuccess(null);
    setScheduleError(null);
    try {
      const payload = {
        morning_time_utc: istToUtc(scheduleForm.morningTimeIst),
        pm_report_time_utc: istToUtc(scheduleForm.unassignedTimeIst),
        evening_time_utc: istToUtc(scheduleForm.eveningTimeIst),
        directors_report_time_utc: istToUtc(scheduleForm.eodReportTimeIst),
        pm_email: scheduleForm.pmEmail,
        directors_email: scheduleForm.directorsEmail
      };
      await projectManagerService.updateConfig(payload);
      setScheduleSuccess('Schedule timings updated and background jobs restarted successfully!');
      setTimeout(() => {
        setShowScheduleModal(false);
        setScheduleSuccess(null);
      }, 1500);
    } catch (err: any) {
      setScheduleError(err?.response?.data?.detail || err.message || 'Failed to save schedule');
    } finally {
      setScheduleSaving(false);
    }
  };

  const triggers: TriggerItem[] = [
    // ────────────── TEAMS TRIGGERS ──────────────
    {
      id: 't1',
      code: 'T1',
      name: 'Morning Task Reminder',
      channel: 'teams',
      timing: 'Daily 10:00 AM IST',
      recipient: 'Active Developers with Due/Overdue tasks',
      desc: 'Native Adaptive Card v1.5 with Overdue/Due-Today alert banners and individual actionable deliverable cards. Redundant progress bars removed.',
      color: 'blue',
      icon: Bell,
      action: async () => projectManagerService.triggerMorningReminder(true),
      preview: {
        title: 'Fanam Task Reminder (Morning)',
        typeBadge: 'Adaptive Card v1.5',
        banner: { type: 'attention', text: '🔴 2 tasks are overdue. Reply below with reason & revised ETA.' },
        content: [
          '📅 Friday, 18 September 2026',
          'Hi Vignesh — you have 2 overdue task(s). Please reply with the reason and a revised ETA.',
          'HRMS PORTAL — ATTENDANCE MODULE [OVERDUE]',
          'Fix biometric sync timeout error (ETA: 17-Sep-2026)',
          'HRMS PORTAL — LEAVE MODULE [DUE TODAY]',
          'Add half-day leave application toggle (ETA: 18-Sep-2026)',
          '💬 Reply directly in this chat — your remarks update the tracker live.'
        ]
      }
    },
    {
      id: 't2',
      code: 'T2',
      name: 'Monday Weekly Kickoff Card',
      channel: 'teams',
      timing: 'Mondays 10:00 AM IST',
      recipient: 'All Active Employees (even with 0 backlog)',
      desc: 'Celebrates 100% completion with All-Clear acknowledgment, or delivers weekly priority deliverables and sprint target metrics.',
      color: 'indigo',
      icon: Sparkles,
      action: async () => projectManagerService.triggerMondayKickoff(),
      preview: {
        title: 'Monday Weekly Kickoff — All Clear!',
        typeBadge: 'Adaptive Card v1.5',
        banner: { type: 'success', text: '🚀 Monday Weekly Kickoff — All Clear!' },
        content: [
          'Total Tasks: 12 | Completed: 12 | Pending: 0 | Overdue: 0',
          'Sprint Completion Rate: 100% (All Clear)',
          'High momentum! Check with your Project Manager for upcoming sprint allocation.'
        ]
      }
    },
    {
      id: 't3',
      code: 'T3',
      name: 'Evening EOD Check-in Card',
      channel: 'teams',
      timing: 'Daily 4:00 PM IST',
      recipient: 'Engineers with open deliverables',
      desc: 'Prompts team members to submit blocker updates or confirm milestone completion before end of day.',
      color: 'violet',
      icon: Clock,
      action: async () => projectManagerService.triggerEveningCheckin(),
      preview: {
        title: 'Fanam Task Reminder (Evening Check-in)',
        typeBadge: 'Adaptive Card v1.5',
        banner: { type: 'warning', text: '🌙 End of Day Check-in' },
        content: [
          'Hi Developer — please confirm which tasks you have completed today and flag any blockers.',
          'AUTOMATION AGENT — TEAMS BOT [DUE TODAY]',
          'Implement Teams Adaptive Card Builder (ETA: Today)',
          '💬 Reply Instructions:',
          '• If completed, reply with: completed',
          '• If not completed, reply with your reason/blocker so the team can assist.'
        ]
      }
    },
    {
      id: 't4',
      code: 'T4',
      name: 'New Task Assigned (Toast Card)',
      channel: 'teams',
      timing: 'Continuous (Every 2 mins)',
      recipient: 'Newly assigned developer',
      desc: 'Toast-style Adaptive Card v1.5 without emojis. Features project accent, bold deliverable title, monospace due date, status & description chips, and Kanban reference.',
      color: 'cyan',
      icon: Layers,
      action: async ({ recipientEmail, forceRecipient }) => 
        projectManagerService.triggerNewTaskCheck({
          recipient_email: recipientEmail,
          force_recipient: forceRecipient,
          force_test: true,
        }),
      preview: {
        title: 'New Task Assigned',
        typeBadge: 'Adaptive Card v1.5 (Toast)',
        content: [
          'NEW TASK ASSIGNED',
          'Hi Nehasri — this just landed in your tracker.',
          'AUTOMATION AGENT',
          'Testing · Due 09/19/2026',
          'Status: Not started · Description: No description yet',
          'This is an automated message. Check the Kanban Board for full details.'
        ]
      }
    },
    {
      id: 't5',
      code: 'T5',
      name: 'Teams Reply Poller & Gemini AI Mitigation',
      channel: 'teams',
      timing: 'Continuous (Every 30 secs)',
      recipient: 'Replying developer',
      desc: 'Polls 1:1 Teams chats for developer status remarks, syncs them directly to Task Comments & Activity in the database, and returns AI technical unblocking tips.',
      color: 'amber',
      icon: MessageSquare,
      action: async () => projectManagerService.triggerPollRepliesSync(),
      preview: {
        title: 'Teams Reply Poller + Gemini AI Solution',
        typeBadge: 'Two-Way AI Integration',
        banner: { type: 'warning', text: 'Live Task Remarks Sync & AI Advice' },
        content: [
          'Developer Remarks synced to Database: "[Teams Reply - 18-Sep] Waiting on backend endpoint review"',
          'Gemini AI Reply in Teams Chat:',
          '"Bot: Consider verifying the Bearer token headers in router.py and ensure the Azure AD App registration includes Delegated Chat.ReadWrite permissions."'
        ]
      }
    },
    {
      id: 't6',
      code: 'T6',
      name: 'Direct Custom Teams Bot Message',
      channel: 'teams',
      timing: 'On-Demand',
      recipient: 'Designated recipient email',
      desc: 'Sends a direct custom notification via Microsoft Graph API to verify bot authentication, chat resolution, and delivery.',
      color: 'sky',
      icon: Send,
      action: async ({ recipientEmail, forceRecipient }) => 
        projectManagerService.sendTestTeamsMessage({
          recipient_email: recipientEmail,
          force_recipient: forceRecipient,
          message: 'Diagnostic test notification from the Fanam PM Automation Agent. Microsoft Teams Graph API integration is active and operating normally.'
        }),
      preview: {
        title: 'Teams Bot Diagnostic Verification',
        typeBadge: 'Graph API Message',
        banner: { type: 'attention', text: '🔔 Fanam PM Agent — Teams Bot Test' },
        content: [
          'This is a verification test notification from the Fanam PM Agent.',
          'Microsoft Teams Graph API integration is active and operating normally.',
          'Target Recipient: ' + targetEmail,
          'Timestamp: Current IST Timestamp'
        ]
      }
    },

    // ────────────── EMAIL TRIGGERS ──────────────
    {
      id: 'm1',
      code: 'M1',
      name: 'Daily PM Unassigned Resources Alert',
      channel: 'email',
      timing: 'Daily 11:00 AM IST',
      recipient: 'Project Manager (PM_EMAIL)',
      desc: 'Morning operational alert: identifies engineers with zero active tasks assigned today so tasks can be allotted from the backlog.',
      color: 'amber',
      icon: AlertTriangle,
      action: async () => projectManagerService.triggerUnassignedReport(),
      preview: {
        title: 'Daily PM Unassigned Resources Alert',
        subject: '[Fanam Tracker] Unassigned Employees Report — DD-Mon-YYYY',
        typeBadge: 'HTML Email',
        banner: { type: 'warning', text: '⚠️ Morning Backlog Allotment Alert' },
        content: [
          'Attention: Engineers with zero active tasks assigned today:',
          '• Priya (Frontend): 0 active tasks | Status: Bench / Unallocated',
          '• Karthik (Backend): 0 active tasks | Status: Bench / Unallocated',
          'Action Required: Review product backlog and allocate sprint deliverables.'
        ]
      }
    },
    {
      id: 'm2',
      code: 'M2',
      name: 'End-of-Day (EOD) PM Consolidated Workload',
      channel: 'email',
      timing: 'Daily 05:30 PM IST',
      recipient: 'Project Manager (PM_EMAIL)',
      desc: 'Evening executive workload digest: Company Snapshot KPIs, per-engineer workload breakdown table, tasks completed today, and active overdue blockers.',
      color: 'teal',
      icon: FileText,
      action: async () => projectManagerService.triggerDailyReport(),
      preview: {
        title: 'EOD PM Consolidated Workload Digest',
        subject: '[Fanam Tracker] Daily Resource & Workload Report — DD-Mon-YYYY',
        typeBadge: 'HTML Email',
        banner: { type: 'success', text: '📋 Evening Workload & Velocity Digest' },
        content: [
          'Company Snapshot: 32 Active Team Members | 6 Completed Today | 2 Overdue',
          'Workload Matrix: Balanced (18), Over-allocated (4), Under-allocated (2)',
          'Tasks Completed Today: 6 tasks across HRMS Portal & Automation Agent',
          'Central Database: Synchronized automatically'
        ]
      }
    },
    {
      id: 'm3',
      code: 'M3',
      name: 'Weekly Project Status & Risk Report',
      channel: 'email',
      timing: 'Fridays 05:30 PM IST',
      recipient: 'PM & Directors',
      desc: 'Consolidated Friday sprint report: progress bars per project, weekly milestone commitments vs achievements, and delivery risk radar.',
      color: 'violet',
      icon: BarChart3,
      action: async () => projectManagerService.triggerWeeklyReport(),
      preview: {
        title: 'Weekly Project Status & Risk Summary',
        subject: '[Fanam Tracker] Weekly Project Status & Risk Report — DD-Mon-YYYY',
        typeBadge: 'HTML Email',
        banner: { type: 'attention', text: '📊 Friday Sprint Delivery Radar' },
        content: [
          'Project Portfolio Progress:',
          '• HRMS Portal: 74% Complete (On Track)',
          '• Automation Agent: 52% Complete (Sprint Risk)',
          'Delivery Risk Radar: Blocker in Teams-API integration — waiting on admin consent',
          'Sprint Velocity: 18 deliverables delivered across 4 projects this week'
        ]
      }
    },
    {
      id: 'm4',
      code: 'M4',
      name: 'Weekly Resource Utilization & Bench Report',
      channel: 'email',
      timing: 'Saturdays 05:30 PM IST',
      recipient: 'PM & Operations Leadership',
      desc: 'Analyzes developer burnout (>40 hrs) and bench capacity (0 hrs), providing automated workload re-balancing advice.',
      color: 'amber',
      icon: Sliders,
      action: async () => projectManagerService.triggerUtilizationReport(),
      preview: {
        title: 'Resource Utilization & Bench Report',
        subject: '[Fanam Tracker] Weekly Resource Utilization & PM Analytics — DD-Mon-YYYY',
        typeBadge: 'HTML Email',
        banner: { type: 'warning', text: '⚖️ Capacity & Burnout Analysis' },
        content: [
          'Total Team Hours: 342 hrs  |  Average Efficiency: 88%',
          'Workload Tiers:',
          '🔴 Over-allocated (>40h): Deepan (46h), Suresh (42h) — Burnout Risk',
          '🟢 Balanced (30-40h): Vignesh (38h), Neha (35h)',
          '🟡 Under-allocated (<30h): Karthik (22h)',
          '⚪ Bench (0h): Priya (0h) — Available for new projects'
        ]
      }
    },
    {
      id: 'm5',
      code: 'M5',
      name: 'Monthly Executive Strategic Health Report',
      channel: 'email',
      timing: 'Month-End 05:30 PM IST',
      recipient: 'Company Directors',
      desc: 'High-level strategic governance report: monthly deliverable scope, completion percentage, billable velocity, and monthly anniversaries.',
      color: 'rose',
      icon: Calendar,
      action: async () => projectManagerService.triggerMonthlyReport(),
      preview: {
        title: 'Monthly Executive Strategic Health Report',
        subject: '[Fanam Tracker] Monthly Executive & HR Health Report — Month YYYY',
        typeBadge: 'Executive HTML Email',
        banner: { type: 'success', text: '📈 Monthly Governance Summary' },
        content: [
          'Total Monthly Deliverables: 84 tasks',
          'Completed Deliverables: 72 tasks (86% sprint efficiency)',
          'Carried Forward Overdue Risks: 4 tasks',
          'Service Milestones celebrated this month: 2 team members'
        ]
      }
    },
    {
      id: 'm6',
      code: 'M6',
      name: 'Work Anniversary Milestone Alerts',
      channel: 'email',
      timing: 'Daily 12:30 PM IST',
      recipient: 'Milestone Employee, HR, PM, Directors',
      desc: 'Automated milestone recognition based on Date of Joining: 1-Yr appraisal notice, 3-Yr recognition letter, or 5-Yr Director reward alert.',
      color: 'orange',
      icon: Award,
      action: async ({ recipientEmail, milestoneYears: years }) => 
        projectManagerService.triggerMilestoneTest({
          employee_name: 'Vinay R',
          mock_years: years || 3,
          mock_email: recipientEmail
        }),
      preview: {
        title: 'Employee Work Anniversary Recognition',
        subject: '🏆 [Action Required] Milestone Recognition: {Employee Name}',
        typeBadge: 'Celebration HTML Email',
        banner: { type: 'success', text: '🎊 Work Anniversary Recognition' },
        content: [
          '1-Year Alert: Action required email to HR/PM to schedule 1st-year performance appraisal.',
          '3-Year Recognition: Personalized celebration letter recognizing 3 years of contribution to Fanam Digital.',
          '5-Year Milestone: High-priority executive alert to Directors recommending long-service award & retention packages.'
        ]
      }
    },
    {
      id: 'm7',
      code: 'M7',
      name: 'MSAL Token Expiry Health Warning',
      channel: 'email',
      timing: 'Daily 11:30 AM IST & Startup',
      recipient: 'System Admin (Nehasri@FANAMDIGITAL.COM)',
      desc: 'Monitors MSAL OAuth token cache age. Alerts admins via email if silent refresh fails or cache is nearing 90-day threshold.',
      color: 'red',
      icon: ShieldAlert,
      action: async () => projectManagerService.triggerTokenCheck(),
      preview: {
        title: 'MSAL Token Health Warning',
        subject: '⚠️ [URGENT] Fanam Teams Agent — Interactive Authentication Required',
        typeBadge: 'Admin Warning Email',
        banner: { type: 'attention', text: '⚠️ OAuth Token Refresh Warning' },
        content: [
          'Status: Active cache age check',
          'The Teams token cache has been monitored.',
          'If approaching 80+ days, warning email instructs administrator to run "python auth_teams.py".'
        ]
      }
    },
    {
      id: 'm8',
      code: 'M8',
      name: 'Task Reminder Email Fallback',
      channel: 'email',
      timing: 'Instant upon Teams delivery failure',
      recipient: 'Affected Developer',
      desc: 'Automatic safety fallback: If Teams API fails to reach an employee, sends an HTML email with full task tables and ETAs.',
      color: 'stone',
      icon: AlertTriangle,
      action: async ({ recipientEmail }) => projectManagerService.triggerEmailFallbackTest(recipientEmail),
      preview: {
        title: 'Task Reminder Email Fallback',
        subject: '[Fanam Tracker] Morning Reminder — 2 task(s) — DD-Mon-YYYY',
        typeBadge: 'HTML Backup Email',
        banner: { type: 'warning', text: 'Backup notification: Teams DM was unavailable' },
        content: [
          'Hello Developer, here is your assigned deliverable list:',
          'Task Table:',
          '• Build Employee Profile Edit Dialog | HRMS Portal | ETA: Today | DUE TODAY',
          '• Fix biometric sync timeout error | HRMS Portal | ETA: 17-Sep-2026 | OVERDUE',
          'Please reply via email or Teams with your task updates.'
        ]
      }
    }
  ];

  // Filter triggers based on selected channel and search text
  const filteredTriggers = triggers.filter(t => {
    if (channelFilter !== 'all' && t.channel !== channelFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q) ||
        t.recipient.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExecuteTrigger = async (trigger: TriggerItem) => {
    const id = trigger.id;
    setStatusMap(prev => ({ ...prev, [id]: 'loading' }));
    setResultMap(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });

    try {
      const res = await trigger.action({
        recipientEmail: targetEmail.trim(),
        forceRecipient: forceDelivery,
        milestoneYears: trigger.id === 'm6' ? milestoneYears : undefined
      });

      const resData = res?.data || {};
      const summaryMsg = resData.message || resData.detail || (resData.sent !== undefined ? `Dispatched (${resData.sent} sent)` : 'Trigger executed successfully!');

      setStatusMap(prev => ({ ...prev, [id]: 'success' }));
      setResultMap(prev => ({
        ...prev,
        [id]: {
          ok: true,
          msg: summaryMsg,
          detail: resData.chat_id ? `Chat: ${resData.chat_id} | Msg: ${resData.message_id || 'OK'}` : (resData.method ? `Method: ${resData.method}` : undefined)
        }
      }));

      if (onActivityTriggered) {
        setTimeout(onActivityTriggered, 1500);
      }
    } catch (err: any) {
      const errText = err.response?.data?.detail || err.response?.data?.message || err.message || 'Trigger execution failed';
      setStatusMap(prev => ({ ...prev, [id]: 'error' }));
      setResultMap(prev => ({
        ...prev,
        [id]: {
          ok: false,
          msg: errText
        }
      }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Strategy Intro */}
      <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
                Studio & Testing
              </span>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Trigger Control Center & Message Redesign Studio
              </h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Test every Microsoft Teams card and Email report individually on-demand to inspect design, typography, and delivery.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canManageSchedule && (
              <button
                type="button"
                onClick={handleOpenScheduleModal}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 transition-all cursor-pointer shadow-xs"
              >
                <Clock size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span>Configure Timings</span>
              </button>
            )}

            {/* Channel Filter Pills */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/60 w-max">
              <button
                onClick={() => setChannelFilter('all')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  channelFilter === 'all'
                    ? 'bg-white dark:!bg-slate-700 text-slate-900 dark:!text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                All Triggers ({triggers.length})
              </button>
              <button
                onClick={() => setChannelFilter('teams')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  channelFilter === 'teams'
                    ? 'bg-white dark:!bg-slate-700 text-blue-600 dark:!text-blue-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Teams Cards (6)
              </button>
              <button
                onClick={() => setChannelFilter('email')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  channelFilter === 'email'
                    ? 'bg-white dark:!bg-slate-700 text-emerald-600 dark:!text-emerald-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Email Reports (8)
              </button>
            </div>
          </div>
        </div>

        {/* Global Test Target Controls */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-6 space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <User size={13} className="text-slate-400" />
              Target Test Recipient Email (For direct tests & overrides)
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={targetEmail}
                onChange={e => setTargetEmail(e.target.value)}
                placeholder="developer@fanamdigital.com"
                className="flex-1 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            {/* Quick Email Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] uppercase font-bold text-slate-400">Quick:</span>
              {quickEmails.map(em => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setTargetEmail(em)}
                  className={`text-[11px] px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                    targetEmail === em
                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 font-semibold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {em.split('@')[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Safety & Delivery Mode
            </label>
            <label className="flex items-center gap-2 p-2 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800/40 transition-colors">
              <input
                type="checkbox"
                checked={forceDelivery}
                onChange={e => setForceDelivery(e.target.checked)}
                className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Force direct delivery <span className="text-[10px] text-slate-400">(bypass test redirect)</span>
              </span>
            </label>
          </div>

          <div className="md:col-span-3">
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search triggers (e.g. Kickoff, EOD, Reminder)..."
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Grid of All Trigger Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredTriggers.map((t) => {
          const status = statusMap[t.id] || 'idle';
          const result = resultMap[t.id];
          const IconComp = t.icon;

          return (
            <div
              key={t.id}
              className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                {/* Header Row: ID, Channel Badge, Timing */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center border border-slate-200 dark:border-slate-700">
                      {t.code}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                        t.channel === 'teams'
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/40'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/40'
                      }`}
                    >
                      {t.channel === 'teams' ? 'Teams Card' : 'Outlook Email'}
                    </span>
                  </div>

                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock size={12} className="text-slate-400" />
                    {t.timing}
                  </span>
                </div>

                {/* Title & Description */}
                <div className="mb-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1 flex items-center gap-2">
                    <IconComp size={16} className={t.channel === 'teams' ? 'text-blue-500' : 'text-emerald-500'} />
                    {t.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.desc}
                  </p>
                </div>

                {/* Recipient info */}
                <div className="bg-slate-50 dark:bg-slate-900/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80 mb-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">To Whom:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 text-right truncate max-w-[240px]">
                      {t.recipient}
                    </span>
                  </div>
                </div>

                {/* Optional parameter for Milestones */}
                {t.id === 'm6' && (
                  <div className="flex items-center gap-2 mb-3 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-xl border border-amber-200/60 dark:border-amber-900/40 text-xs">
                    <span className="font-semibold text-amber-800 dark:text-amber-300">Milestone Year:</span>
                    <select
                      value={milestoneYears}
                      onChange={e => setMilestoneYears(Number(e.target.value))}
                      className="text-xs bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-lg px-2 py-1 font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
                    >
                      <option value={1}>1-Year (Appraisal Notice to HR/PM)</option>
                      <option value={3}>3-Year (Appreciation Letter to Employee)</option>
                      <option value={5}>5-Year (Long-Service Award to Directors)</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Status / Output Banner if executed */}
              {result && (
                <div
                  className={`p-3 rounded-xl mb-3 text-xs border ${
                    result.ok
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                      : 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300 border-red-200 dark:border-red-800/50'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {result.ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" /> : <XCircle size={15} className="mt-0.5 shrink-0 text-red-600" />}
                    <div className="flex-1">
                      <p className="font-semibold">{result.msg}</p>
                      {result.detail && <p className="text-[11px] opacity-80 mt-0.5">{result.detail}</p>}
                    </div>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <button
                  onClick={() => handleExecuteTrigger(t)}
                  disabled={status === 'loading'}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer ${
                    t.channel === 'teams'
                      ? 'bg-blue-600 hover:bg-blue-700 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  } disabled:opacity-50`}
                >
                  {status === 'loading' ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      Triggering...
                    </>
                  ) : (
                    <>
                      <Send size={13} />
                      Trigger Manually
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActivePreview(t)}
                  className="py-2 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Inspect message layout & design"
                >
                  <Eye size={13} />
                  Preview Design
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Message Preview Modal */}
      {activePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[85vh] overflow-hidden flex flex-col shadow-2xl">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
                  {activePreview.code}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {activePreview.name} — Message Layout
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {activePreview.channel === 'teams' ? 'Teams Native Adaptive Card' : 'Outlook HTML Email Template'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Visual vs JSON Schema Mode Switcher */}
                {activePreview.channel === 'teams' && (
                  <div className="flex items-center bg-slate-200/80 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-300/60 dark:border-slate-700/60">
                    <button
                      onClick={() => setPreviewTab('visual')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        previewTab === 'visual'
                          ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      <Eye size={12} />
                      Visual Card
                    </button>
                    <button
                      onClick={() => setPreviewTab('json')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        previewTab === 'json'
                          ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      <Code size={12} />
                      Card JSON
                    </button>
                  </div>
                )}

                <button
                  onClick={() => setActivePreview(null)}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto custom-scrollbar space-y-4">
              {activePreview.preview.subject && (
                <div className="bg-slate-100 dark:bg-slate-900/80 p-2.5 rounded-xl text-xs font-mono text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800">
                  <span className="font-bold text-slate-500">Subject: </span>
                  {activePreview.preview.subject}
                </div>
              )}

              {previewTab === 'json' && activePreview.channel === 'teams' ? (
                /* JSON Schema Tab */
                <div className="relative bg-slate-900 text-slate-200 rounded-xl p-4 font-mono text-xs border border-slate-800 overflow-hidden">
                  <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800 text-slate-400 text-[11px]">
                    <span className="font-semibold text-slate-300">AdaptiveCard v1.5 JSON Payload</span>
                    <button
                      onClick={() => {
                        const jsonStr = JSON.stringify(
                          activePreview.id === 't4'
                            ? {
                                type: "AdaptiveCard",
                                "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
                                version: "1.5",
                                body: [
                                  {
                                    type: "TextBlock",
                                    text: "NEW TASK ASSIGNED",
                                    size: "Small",
                                    weight: "Bolder",
                                    isSubtle: true,
                                    spacing: "None"
                                  },
                                  {
                                    type: "TextBlock",
                                    text: `Hi **${targetEmail.split('@')[0] || 'Nehasri'}** — this just landed in your tracker.`,
                                    size: "Medium",
                                    wrap: true,
                                    spacing: "Small"
                                  },
                                  {
                                    type: "TextBlock",
                                    text: "AUTOMATION AGENT",
                                    size: "Medium",
                                    weight: "Bolder",
                                    color: "accent",
                                    spacing: "Medium"
                                  },
                                  {
                                    type: "ColumnSet",
                                    spacing: "Small",
                                    columns: [
                                      {
                                        type: "Column",
                                        width: "stretch",
                                        items: [
                                          {
                                            type: "TextBlock",
                                            text: "Testing",
                                            size: "Large",
                                            weight: "Bolder",
                                            wrap: true,
                                            spacing: "None"
                                          }
                                        ]
                                      },
                                      {
                                        type: "Column",
                                        width: "auto",
                                        items: [
                                          {
                                            type: "TextBlock",
                                            text: "Due 09/19/2026",
                                            size: "Medium",
                                            weight: "Bolder",
                                            color: "accent",
                                            fontType: "Monospace",
                                            horizontalAlignment: "Right",
                                            spacing: "None"
                                          }
                                        ]
                                      }
                                    ]
                                  },
                                  {
                                    type: "ColumnSet",
                                    spacing: "Small",
                                    columns: [
                                      {
                                        type: "Column",
                                        width: "auto",
                                        items: [
                                          {
                                            type: "Container",
                                            style: "emphasis",
                                            bleed: false,
                                            items: [
                                              {
                                                type: "TextBlock",
                                                text: "Not started",
                                                size: "Small",
                                                weight: "Bolder",
                                                wrap: true,
                                                spacing: "None"
                                              }
                                            ]
                                          }
                                        ]
                                      },
                                      {
                                        type: "Column",
                                        width: "auto",
                                        items: [
                                          {
                                            type: "Container",
                                            style: "emphasis",
                                            bleed: false,
                                            items: [
                                              {
                                                type: "TextBlock",
                                                text: "No description yet",
                                                size: "Small",
                                                weight: "Bolder",
                                                isSubtle: true,
                                                wrap: true,
                                                spacing: "None"
                                              }
                                            ]
                                          }
                                        ]
                                      }
                                    ]
                                  },
                                  {
                                    type: "TextBlock",
                                    text: "This is an automated message. Check the Kanban Board for full details.",
                                    size: "Small",
                                    isSubtle: true,
                                    wrap: true,
                                    spacing: "Medium",
                                    separator: true
                                  }
                                ]
                              }
                            : {
                                type: "AdaptiveCard",
                                version: "1.5",
                                body: activePreview.preview.content
                              },
                          null,
                          2
                        );
                        navigator.clipboard.writeText(jsonStr);
                        setCopiedJson(true);
                        setTimeout(() => setCopiedJson(false), 2000);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedJson ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                      {copiedJson ? 'Copied!' : 'Copy JSON'}
                    </button>
                  </div>
                  <pre className="overflow-x-auto max-h-[340px] custom-scrollbar text-[11px] leading-relaxed text-slate-300">
                    {JSON.stringify(
                      activePreview.id === 't4'
                        ? {
                            type: "AdaptiveCard",
                            "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
                            version: "1.5",
                            body: [
                              {
                                type: "TextBlock",
                                text: "NEW TASK ASSIGNED",
                                size: "Small",
                                weight: "Bolder",
                                isSubtle: true,
                                spacing: "None"
                              },
                              {
                                type: "TextBlock",
                                text: `Hi **${targetEmail.split('@')[0] || 'Nehasri'}** — this just landed in your tracker.`,
                                size: "Medium",
                                wrap: true,
                                spacing: "Small"
                              },
                              {
                                type: "TextBlock",
                                text: "AUTOMATION AGENT",
                                size: "Medium",
                                weight: "Bolder",
                                color: "accent",
                                spacing: "Medium"
                              },
                              {
                                type: "ColumnSet",
                                spacing: "Small",
                                columns: [
                                  {
                                    type: "Column",
                                    width: "stretch",
                                    items: [
                                      {
                                        type: "TextBlock",
                                        text: "Testing",
                                        size: "Large",
                                        weight: "Bolder",
                                        wrap: true,
                                        spacing: "None"
                                      }
                                    ]
                                  },
                                  {
                                    type: "Column",
                                    width: "auto",
                                    items: [
                                      {
                                        type: "TextBlock",
                                        text: "Due 09/19/2026",
                                        size: "Medium",
                                        weight: "Bolder",
                                        color: "accent",
                                        fontType: "Monospace",
                                        horizontalAlignment: "Right",
                                        spacing: "None"
                                      }
                                    ]
                                  }
                                ]
                              },
                              {
                                type: "ColumnSet",
                                spacing: "Small",
                                columns: [
                                  {
                                    type: "Column",
                                    width: "auto",
                                    items: [
                                      {
                                        type: "Container",
                                        style: "emphasis",
                                        bleed: false,
                                        items: [
                                          {
                                            type: "TextBlock",
                                            text: "Not started",
                                            size: "Small",
                                            weight: "Bolder",
                                            wrap: true,
                                            spacing: "None"
                                          }
                                        ]
                                      }
                                    ]
                                  },
                                  {
                                    type: "Column",
                                    width: "auto",
                                    items: [
                                      {
                                        type: "Container",
                                        style: "emphasis",
                                        bleed: false,
                                        items: [
                                          {
                                            type: "TextBlock",
                                            text: "No description yet",
                                            size: "Small",
                                            weight: "Bolder",
                                            isSubtle: true,
                                            wrap: true,
                                            spacing: "None"
                                          }
                                        ]
                                      }
                                    ]
                                  }
                                ]
                              },
                              {
                                type: "TextBlock",
                                text: "This is an automated message. Check the Kanban Board for full details.",
                                size: "Small",
                                isSubtle: true,
                                wrap: true,
                                spacing: "Medium",
                                separator: true
                              }
                            ]
                          }
                        : {
                            type: "AdaptiveCard",
                            version: "1.5",
                            body: activePreview.preview.content
                          },
                      null,
                      2
                    )}
                  </pre>
                </div>
              ) : activePreview.id === 't4' ? (
                /* ── T4 NEW TASK ASSIGNED TOAST CARD ── */
                <div className="border border-slate-200 dark:border-slate-700/80 rounded-2xl p-5 bg-white dark:bg-[#1b1e2b] shadow-sm space-y-3 font-sans">
                  {/* Subtle Category Header */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">
                      NEW TASK ASSIGNED
                    </div>
                    <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Hi <strong className="text-slate-900 dark:text-white font-bold">{targetEmail.split('@')[0] || 'Developer'}</strong> — this just landed in your tracker.
                    </div>
                  </div>

                  {/* Project Name (Accent text) */}
                  <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wide pt-1">
                    AUTOMATION AGENT
                  </div>

                  {/* Task Title & Due Date Columns */}
                  <div className="flex items-start justify-between gap-3 pt-0.5">
                    <div className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      Testing
                    </div>
                    <div className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 rounded-md border border-blue-200/80 dark:border-blue-900/60 shrink-0">
                      Due 09/19/2026
                    </div>
                  </div>

                  {/* Emphasis Chips (Status & Description) */}
                  <div className="flex flex-wrap items-center gap-2 pt-1.5">
                    <div className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/60 rounded-md text-xs font-bold text-slate-700 dark:text-slate-200">
                      Not started
                    </div>
                    <div className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/60 rounded-md text-xs font-semibold text-slate-500 dark:text-slate-400">
                      No description yet
                    </div>
                  </div>

                  {/* Separator and Kanban Footer */}
                  <div className="border-t border-slate-200/80 dark:border-slate-800/80 pt-3 mt-3">
                    <div className="text-[11px] text-slate-400 dark:text-slate-500">
                      This is an automated message. Check the Kanban Board for full details.
                    </div>
                  </div>
                </div>
              ) : (
                /* Simulated Standard Card Shell for Other Triggers */
                <div className="border border-slate-200 dark:border-slate-700/80 rounded-xl p-4 bg-[#f8f9fc] dark:bg-[#0b0f19] space-y-3 font-sans">
                  <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {activePreview.preview.title}
                    </h4>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300">
                      {activePreview.preview.typeBadge}
                    </span>
                  </div>

                  {activePreview.preview.banner && (
                    <div
                      className={`p-3 rounded-lg text-xs font-bold ${
                        activePreview.preview.banner.type === 'attention'
                          ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-l-4 border-red-500'
                          : activePreview.preview.banner.type === 'warning'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-l-4 border-amber-500'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-l-4 border-emerald-500'
                      }`}
                    >
                      {activePreview.preview.banner.text}
                    </div>
                  )}

                  <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    {activePreview.preview.content.map((c, i) => (
                      <div key={i} className="p-2 rounded bg-white dark:bg-[#131b2e] border border-slate-200/70 dark:border-slate-800">
                        {c}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/50">
              <button
                onClick={() => setActivePreview(null)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close Preview
              </button>
              <button
                onClick={() => {
                  const toRun = activePreview;
                  setActivePreview(null);
                  handleExecuteTrigger(toRun);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Send size={13} />
                Trigger This Message Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Configuration Modal (Admin / HR / Manager) */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/40">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-xl border border-indigo-200 dark:border-indigo-800">
                  <Clock size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    Automated Trigger Schedule
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
                      IST (Local)
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Set daily broadcast times. Changes apply immediately to background jobs.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm font-bold px-2 py-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveSchedule} className="p-6 overflow-y-auto space-y-4 text-xs">
              {scheduleLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500">
                  <Loader2 size={24} className="animate-spin text-indigo-600" />
                  <span>Loading schedule configuration...</span>
                </div>
              ) : (
                <>
                  {scheduleSuccess && (
                    <div className="p-3 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center gap-2 font-medium">
                      <CheckCircle2 size={16} />
                      <span>{scheduleSuccess}</span>
                    </div>
                  )}

                  {scheduleError && (
                    <div className="p-3 bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-xl flex items-center gap-2 font-medium">
                      <XCircle size={16} />
                      <span>{scheduleError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        🌅 Morning Standup (T1)
                      </label>
                      <input
                        type="time"
                        value={scheduleForm.morningTimeIst}
                        onChange={e => setScheduleForm(prev => ({ ...prev, morningTimeIst: e.target.value }))}
                        required
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                      <span className="text-[10px] text-slate-400">Default: 10:00 AM IST</span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        📋 Unassigned Alert (M1)
                      </label>
                      <input
                        type="time"
                        value={scheduleForm.unassignedTimeIst}
                        onChange={e => setScheduleForm(prev => ({ ...prev, unassignedTimeIst: e.target.value }))}
                        required
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                      <span className="text-[10px] text-slate-400">Default: 11:00 AM IST</span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        🌇 Evening Check-in (T3)
                      </label>
                      <input
                        type="time"
                        value={scheduleForm.eveningTimeIst}
                        onChange={e => setScheduleForm(prev => ({ ...prev, eveningTimeIst: e.target.value }))}
                        required
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                      <span className="text-[10px] text-slate-400">Default: 05:00 PM IST</span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        📊 PM Consolidated EOD (M2)
                      </label>
                      <input
                        type="time"
                        value={scheduleForm.eodReportTimeIst}
                        onChange={e => setScheduleForm(prev => ({ ...prev, eodReportTimeIst: e.target.value }))}
                        required
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                      <span className="text-[10px] text-slate-400">Default: 05:30 PM IST</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        Project Manager Email (`PM_EMAIL`)
                      </label>
                      <input
                        type="email"
                        value={scheduleForm.pmEmail}
                        onChange={e => setScheduleForm(prev => ({ ...prev, pmEmail: e.target.value }))}
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        Directors Email (`DIRECTORS_EMAIL`)
                      </label>
                      <input
                        type="text"
                        value={scheduleForm.directorsEmail}
                        onChange={e => setScheduleForm(prev => ({ ...prev, directorsEmail: e.target.value }))}
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                      />
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowScheduleModal(false)}
                      className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={scheduleSaving}
                      className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      {scheduleSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                      <span>Save & Apply Timings</span>
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
