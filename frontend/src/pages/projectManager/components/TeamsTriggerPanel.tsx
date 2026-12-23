import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Send, Bell, RefreshCw, CheckCircle2, XCircle, Loader2,
  Sparkles, Bot, ShieldCheck, Info, User, Check, Copy,
  ExternalLink, Clock, Zap, ArrowRight, MessageSquare,
  Eye, Sliders, AlertTriangle, Layers
} from 'lucide-react';
import { projectManagerService } from '../../../services/projectManagerService';
import { orgApi } from '../../../services/api';
import { useAuthStore } from '../../../stores/authStore';
import AllTriggersStudio from './AllTriggersStudio';

type ReportStatus = 'idle' | 'loading' | 'success' | 'error';

interface TeamsTriggerPanelProps {
  onActivityTriggered?: () => void;
}

const MESSAGE_PRESETS = [
  {
    id: 'standup',
    title: 'Daily Standup Nudge',
    icon: '⚡',
    badge: 'Daily',
    preview: 'Please provide a quick status update on your active deliverables and highlight any blockers.',
    text: 'Please share your daily progress update and blocker status for your assigned deliverables. If you have completed any items, reply with "completed" to update the tracker.',
  },
  {
    id: 'blocker',
    title: 'Sprint Blocker Check',
    icon: '🚨',
    badge: 'Urgent',
    preview: 'Urgent check-in regarding sprint dependencies and potential delivery delays.',
    text: 'Urgent check-in: We noticed one or more tasks may be facing blockers or dependencies. Please reply with details on what is needed to maintain schedule momentum.',
  },
  {
    id: 'milestone',
    title: 'Milestone Celebration',
    icon: '🎯',
    badge: 'Positive',
    preview: 'Congratulations on reaching your milestone deliverable on schedule!',
    text: '🎉 Outstanding execution! You have successfully reached the target milestone for your deliverables on schedule. Great work maintaining high engineering velocity.',
  },
  {
    id: 'ping',
    title: 'Graph API Connectivity Ping',
    icon: '🧪',
    badge: 'System',
    preview: 'Diagnostic test ping to verify Graph API bot integration and delivery.',
    text: 'This is a verification test notification from the Fanam PM Automation Agent. Microsoft Teams Graph API integration is active and operating normally.',
  },
  {
    id: 'custom',
    title: 'Custom Note',
    icon: '✍️',
    badge: 'Freeform',
    preview: 'Write a custom message note to send to the employee.',
    text: '',
  },
];

export default function TeamsTriggerPanel({ onActivityTriggered }: TeamsTriggerPanelProps) {
  const { orgId } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'studio' | 'direct' | 'batch' | 'poll' | 'scheduler'>('studio');

  // Direct DM state
  const [recipientEmail, setRecipientEmail] = useState('Lakshman@fanamdigital.com');
  const [selectedRecipientName, setSelectedRecipientName] = useState('Lakshman G');
  const [selectedPresetId, setSelectedPresetId] = useState('standup');
  const [customMessage, setCustomMessage] = useState(
    'Please share your daily progress update and blocker status for your assigned deliverables. If you have completed any items, reply with "completed" to update the tracker.'
  );
  const [forceRecipient, setForceRecipient] = useState(false);
  const [directStatus, setDirectStatus] = useState<ReportStatus>('idle');
  const [directResult, setDirectResult] = useState<{
    message?: string;
    chat_id?: string;
    message_id?: string;
    recipient?: string;
    error?: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<'chat' | 'msg' | null>(null);

  // Batch reminders state
  const [batchStatus, setBatchStatus] = useState<ReportStatus>('idle');
  const [batchTargetEmail, setBatchTargetEmail] = useState('');
  const [batchResult, setBatchResult] = useState<{
    sent?: number;
    skipped?: number;
    failed?: number;
    detail?: string;
    error?: string;
  } | null>(null);

  // Poll state
  const [pollStatus, setPollStatus] = useState<ReportStatus>('idle');
  const [pollMsg, setPollMsg] = useState('');

  // Fetch Bot Configuration
  const { data: configRes } = useQuery({
    queryKey: ['teamsBotConfig'],
    queryFn: () => projectManagerService.getConfig().then((res) => res.data).catch(() => null),
    staleTime: 60_000,
  });

  // Fetch Scheduler Status
  const { data: schedRes } = useQuery({
    queryKey: ['teamsSchedulerStatus'],
    queryFn: () => projectManagerService.getSchedulerStatus().then((res) => res.data).catch(() => null),
    staleTime: 60_000,
  });

  // Fetch Employees for Quick Recipient Combobox
  const { data: employeesRes } = useQuery({
    queryKey: ['orgEmployeesForTeams', orgId],
    queryFn: () => (orgId ? orgApi.employees(orgId).then((res) => res.data) : Promise.resolve([])),
    staleTime: 120_000,
  });

  const employees: any[] = Array.isArray(employeesRes) ? employeesRes : [];

  // Top quick recipient chips
  const quickRecipients = useMemo(() => {
    const list = [
      { name: 'Lakshman G', email: 'Lakshman@fanamdigital.com', role: 'Developer' },
      { name: 'Nehasri S', email: 'Nehasri@fanamdigital.com', role: 'Project Manager' },
      { name: 'Bhavyasri V', email: 'bhavyasri@fanamdigital.com', role: 'Manager' },
      { name: 'Eswar E', email: 'eswar@fanamdigital.com', role: 'Team Lead' },
      { name: 'Abishajerlin N', email: 'abisha@fanamdigital.com', role: 'Intern' },
      { name: 'Dhanushya S', email: 'dhanushya@fanamdigital.com', role: 'Intern' },
    ];
    if (employees.length > 0) {
      const apiRecips = employees.slice(0, 6).map((e: any) => ({
        name: e.full_name || e.name,
        email: e.email,
        role: e.designation || e.role || 'Employee',
      }));
      return apiRecips.length > 0 ? apiRecips : list;
    }
    return list;
  }, [employees]);

  // Handle Preset selection
  const handleSelectPreset = (preset: typeof MESSAGE_PRESETS[0]) => {
    setSelectedPresetId(preset.id);
    if (preset.id !== 'custom') {
      setCustomMessage(preset.text);
    }
  };

  // Handle Quick Recipient Selection
  const handleSelectQuickRecipient = (r: { name: string; email: string }) => {
    setRecipientEmail(r.email);
    setSelectedRecipientName(r.name);
  };

  // Trigger Direct Teams DM
  const handleSendDirectTest = async () => {
    setDirectStatus('loading');
    setDirectResult(null);
    try {
      const res = await projectManagerService.sendTestTeamsMessage({
        recipient_email: recipientEmail.trim(),
        message: customMessage.trim() || undefined,
        force_recipient: forceRecipient,
      });
      setDirectStatus('success');
      setDirectResult({
        message: res.data?.message || 'Teams notification delivered successfully!',
        chat_id: res.data?.chat_id,
        message_id: res.data?.message_id,
        recipient: res.data?.recipient || recipientEmail,
      });
      if (onActivityTriggered) {
        setTimeout(onActivityTriggered, 1200);
      }
    } catch (err: any) {
      setDirectStatus('error');
      const errDetail = err.response?.data?.detail || err.message || 'Failed to dispatch Teams notification';
      setDirectResult({
        error: errDetail,
      });
      if (onActivityTriggered) {
        setTimeout(onActivityTriggered, 1500);
      }
    }
  };

  // Trigger Batch Task Reminders
  const handleTriggerBatchReminders = async () => {
    setBatchStatus('loading');
    setBatchResult(null);
    try {
      const res = await projectManagerService.sendRemindersSync({
        target_email: batchTargetEmail.trim() || undefined,
      });
      setBatchStatus('success');
      const d = res.data || {};
      setBatchResult({
        sent: d.sent ?? 0,
        skipped: d.skipped ?? 0,
        failed: d.failed ?? 0,
        detail: d.detail || 'Batch task reminder cycle completed successfully.',
      });
      if (onActivityTriggered) {
        setTimeout(onActivityTriggered, 1500);
      }
    } catch (err: any) {
      setBatchStatus('error');
      setBatchResult({
        error: err.response?.data?.detail || err.message || 'Failed to execute task reminder cycle',
      });
      if (onActivityTriggered) {
        setTimeout(onActivityTriggered, 1500);
      }
    }
  };

  // Trigger Reply Polling
  const handleTriggerPoll = async () => {
    setPollStatus('loading');
    setPollMsg('');
    try {
      const res = await projectManagerService.pollReplies();
      setPollStatus('success');
      setPollMsg(res.data?.message || 'Reply polling triggered in background.');
      setTimeout(() => {
        setPollStatus('idle');
        setPollMsg('');
      }, 5000);
      if (onActivityTriggered) {
        setTimeout(onActivityTriggered, 2000);
      }
    } catch (err: any) {
      setPollStatus('error');
      setPollMsg(err.response?.data?.detail || err.message || 'Failed to poll Teams replies');
      setTimeout(() => {
        setPollStatus('idle');
        setPollMsg('');
      }, 7000);
    }
  };

  const copyToClipboard = (text: string, type: 'chat' | 'msg') => {
    navigator.clipboard.writeText(text);
    setCopiedId(type);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const botEmail = configRes?.teams_sender_email || 'pmagent@fanamdigital.com';
  const isTestMode = configRes?.test_mode_teams ?? true;
  const testEmail = configRes?.test_teams_email || 'test@fanamdigital.com';

  return (
    <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-[0_4px_25px_-5px_rgba(0,0,0,0.05)] overflow-hidden transition-all">
      {/* ─────────────────────────────────────────────────────────────
          1. TOP EXECUTIVE HEADER & ORCHESTRATION COCKPIT
         ───────────────────────────────────────────────────────────── */}
      <div className="p-6 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-b from-slate-50/60 to-white dark:from-slate-900/60 dark:to-[#131b2e]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Title & Bot Branding */}
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#464EB8] to-[#363B82] text-white flex items-center justify-center shadow-md shadow-[#464EB8]/20 shrink-0">
              <MessageSquare size={22} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  Microsoft Teams Automation Hub
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Graph API Active
                </span>
                {isTestMode ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/40">
                    <ShieldCheck size={12} className="text-amber-600 dark:text-amber-400" />
                    Test Mode ({testEmail})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/40">
                    Production Direct Delivery
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Enterprise orchestration for Teams proactive reminders, instant DM triggers, and real-time employee status sync.
              </p>
            </div>
          </div>

          {/* Bot Account Meta Pill */}
          <div className="flex items-center gap-3 self-start lg:self-auto bg-slate-50 dark:bg-slate-900/60 px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-[#464EB8]/10 text-[#464EB8] flex items-center justify-center font-bold text-xs">
              🤖
            </div>
            <div className="text-left">
              <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Sender Bot Account</div>
              <div className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">{botEmail}</div>
            </div>
          </div>
        </div>

        {/* Segmented Navigation Tabs */}
        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 overflow-x-auto custom-scrollbar">
          <button
            onClick={() => setActiveTab('studio')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'studio'
                ? 'bg-[#464EB8] text-white shadow-sm shadow-[#464EB8]/20'
                : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
          >
            <Layers size={14} />
            <span>All Triggers Studio</span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${activeTab === 'studio' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
              }`}>14 Triggers</span>
          </button>

          <button
            onClick={() => setActiveTab('direct')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'direct'
                ? 'bg-[#464EB8] text-white shadow-sm shadow-[#464EB8]/20'
                : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
          >
            <Send size={14} />
            <span>Direct Test DM</span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${activeTab === 'direct' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
              }`}>Instant</span>
          </button>

          <button
            onClick={() => setActiveTab('batch')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'batch'
                ? 'bg-[#464EB8] text-white shadow-sm shadow-[#464EB8]/20'
                : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
          >
            <Bell size={14} />
            <span>Batch Reminders Cycle</span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${activeTab === 'batch' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
              }`}>Automated</span>
          </button>

          <button
            onClick={() => setActiveTab('poll')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'poll'
                ? 'bg-[#464EB8] text-white shadow-sm shadow-[#464EB8]/20'
                : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
          >
            <RefreshCw size={14} />
            <span>Reply Sync & Poll</span>
          </button>

          <button
            onClick={() => setActiveTab('scheduler')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'scheduler'
                ? 'bg-[#464EB8] text-white shadow-sm shadow-[#464EB8]/20'
                : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
          >
            <Clock size={14} />
            <span>Schedule & Health</span>
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          STUDIO TAB: ALL TRIGGERS CATALOG & MESSAGE REDESIGN STUDIO
         ───────────────────────────────────────────────────────────── */}
      {activeTab === 'studio' && (
        <div className="p-6">
          <AllTriggersStudio onActivityTriggered={onActivityTriggered} />
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          2. TAB 1: DIRECT TEST DM (ENTERPRISE SPLIT WORKFLOW)
         ───────────────────────────────────────────────────────────── */}
      {activeTab === 'direct' && (
        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Form Controls (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {/* Quick Recipient Chips */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                Quick Select Recipient:
              </label>
              <div className="flex flex-wrap gap-2">
                {quickRecipients.map((r, idx) => {
                  const isSelected = recipientEmail.toLowerCase() === r.email.toLowerCase();
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectQuickRecipient(r)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 border transition-all cursor-pointer ${isSelected
                          ? 'bg-[#464EB8] text-white border-[#464EB8] shadow-sm'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                    >
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}>
                        {r.name.charAt(0)}
                      </span>
                      <span>{r.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recipient Input / Combobox */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Target Recipient Email:
                </label>
                <span className="text-[11px] text-slate-400">Microsoft 365 / Teams user</span>
              </div>
              <div className="relative">
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => {
                    setRecipientEmail(e.target.value);
                    const match = employees.find((emp: any) => emp.email?.toLowerCase() === e.target.value.toLowerCase());
                    if (match) setSelectedRecipientName(match.full_name || match.name);
                    else setSelectedRecipientName(e.target.value.split('@')[0]);
                  }}
                  placeholder="e.g. employee@fanamdigital.com"
                  className="w-full text-xs font-mono px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-[#464EB8] focus:border-[#464EB8] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Direct Delivery Bypass Switch */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-white">Direct Employee Delivery</span>
                  <span className={`text-[10px] font-mono px-2 py-0.2 rounded font-semibold ${forceRecipient ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}>
                    {forceRecipient ? 'Bypass Test Mode' : 'Test Mode Safe'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {forceRecipient
                    ? 'Delivers directly to the recipient\'s real Teams chat (bypasses test email redirection).'
                    : `Safely redirects to test mailbox (${testEmail}) unless direct delivery is enabled.`}
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={forceRecipient}
                  onChange={(e) => setForceRecipient(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#464EB8]"></div>
              </label>
            </div>

            {/* Message Template Chips */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                Select Message Preset / Template:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {MESSAGE_PRESETS.map((p) => {
                  const isSelected = selectedPresetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPreset(p)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${isSelected
                          ? 'bg-[#464EB8]/10 dark:bg-[#464EB8]/20 border-[#464EB8] ring-1 ring-[#464EB8]'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm">{p.icon}</span>
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {p.badge}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">{p.title}</div>
                      <div className="text-[10px] text-slate-400 dark:text-slate-500 line-clamp-1 mt-0.5">{p.preview}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Message Textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Message Content:
                </label>
                <span className="text-[11px] text-slate-400 font-mono">{customMessage.length} chars</span>
              </div>
              <textarea
                rows={3}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Enter custom notification message or select a preset above..."
                className="w-full text-xs px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-[#464EB8] focus:border-[#464EB8] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 leading-relaxed"
              />
            </div>

            {/* Action Trigger Button */}
            <div className="pt-2">
              <button
                onClick={handleSendDirectTest}
                disabled={directStatus === 'loading' || !recipientEmail.trim()}
                className="w-full py-3 px-5 bg-gradient-to-r from-[#464EB8] to-[#363B82] hover:from-[#3D44A6] hover:to-[#2B2F6E] text-white font-semibold text-xs rounded-xl shadow-md hover:shadow-lg shadow-[#464EB8]/20 transition-all flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              >
                {directStatus === 'loading' ? (
                  <>
                    <Loader2 size={16} className="animate-spin text-white" />
                    <span>Dispatching via Microsoft Graph API...</span>
                  </>
                ) : directStatus === 'success' ? (
                  <>
                    <CheckCircle2 size={16} className="text-emerald-300" />
                    <span>Send Another Teams Test Message</span>
                  </>
                ) : directStatus === 'error' ? (
                  <>
                    <XCircle size={16} className="text-rose-300" />
                    <span>Retry Dispatching Message</span>
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    <span>Trigger Teams Message via Graph API</span>
                  </>
                )}
              </button>
            </div>

            {/* Structured Result Card */}
            {directResult && (
              <div
                className={`p-4 rounded-xl border text-xs transition-all ${directResult.error
                    ? 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
                    : 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-950 dark:text-emerald-200'
                  }`}
              >
                <div className="flex items-start gap-3">
                  {directResult.error ? (
                    <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                      <XCircle size={18} />
                    </div>
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <CheckCircle2 size={18} />
                    </div>
                  )}
                  <div className="space-y-2 w-full overflow-hidden">
                    <div className="font-bold text-sm">
                      {directResult.error ? 'Delivery Failed' : directResult.message || 'Teams DM Successfully Delivered!'}
                    </div>

                    {directResult.error ? (
                      <p className="font-mono text-[11px] p-2.5 bg-white/80 dark:bg-slate-900/80 rounded-lg border border-rose-200 dark:border-rose-900/50 break-all text-rose-800 dark:text-rose-300">
                        {directResult.error}
                      </p>
                    ) : (
                      <div className="space-y-1.5 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500 dark:text-slate-400 font-medium">Delivered To:</span>
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{directResult.recipient}</span>
                        </div>

                        {directResult.chat_id && (
                          <div className="flex items-center justify-between p-2 bg-white/70 dark:bg-slate-900/80 rounded-lg border border-emerald-200/80 dark:border-emerald-800/50 font-mono text-[10px]">
                            <span className="truncate max-w-[280px]">Chat ID: {directResult.chat_id}</span>
                            <button
                              onClick={() => copyToClipboard(directResult.chat_id!, 'chat')}
                              className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-100 flex items-center gap-1 font-semibold ml-2 cursor-pointer"
                            >
                              {copiedId === 'chat' ? <Check size={12} /> : <Copy size={12} />}
                              <span>{copiedId === 'chat' ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        )}

                        {directResult.message_id && (
                          <div className="flex items-center justify-between p-2 bg-white/70 dark:bg-slate-900/80 rounded-lg border border-emerald-200/80 dark:border-emerald-800/50 font-mono text-[10px]">
                            <span className="truncate max-w-[280px]">Message ID: {directResult.message_id}</span>
                            <button
                              onClick={() => copyToClipboard(directResult.message_id!, 'msg')}
                              className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-100 flex items-center gap-1 font-semibold ml-2 cursor-pointer"
                            >
                              {copiedId === 'msg' ? <Check size={12} /> : <Copy size={12} />}
                              <span>{copiedId === 'msg' ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Live Teams Card Preview (5 cols) */}
          <div className="lg:col-span-5 bg-slate-900 rounded-2xl p-4 shadow-xl border border-slate-800 text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                <span className="font-semibold text-slate-300 ml-1">Microsoft Teams Live Preview</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                Dark Mode Simulation
              </span>
            </div>

            {/* Teams Chat Bubble Wrapper */}
            <div className="space-y-3">
              {/* Bot Identity Header */}
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#464EB8] text-white flex items-center justify-center font-bold text-xs shadow-sm">
                  PA
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-white">Fanam PM Agent</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#464EB8] text-white uppercase tracking-wider">
                      BOT
                    </span>
                    <span className="text-[10px] text-slate-400">Today at 2:15 PM</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">{botEmail}</div>
                </div>
              </div>

              {/* The New Enterprise Card Rendered Preview */}
              <div className="bg-white text-slate-900 rounded-xl overflow-hidden shadow-lg border border-slate-200">
                {/* Gradient Header */}
                <div className="bg-gradient-to-r from-[#464EB8] to-[#2B317E] p-3.5 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-md bg-white/20 flex items-center justify-center text-xs">
                      ⚡
                    </div>
                    <div>
                      <div className="text-xs font-bold">Fanam PM Agent — Notification</div>
                      <div className="text-[9px] text-white/80">Project Planning & Allocation Engine</div>
                    </div>
                  </div>
                  <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-white/15 border border-white/20">
                    Live Test
                  </span>
                </div>

                {/* Card Body */}
                <div className="p-3.5 space-y-2.5">
                  <div className="text-xs">
                    <span className="font-semibold text-slate-900">Hello {selectedRecipientName || 'Lakshman G'},</span>
                  </div>

                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed font-normal">
                    {customMessage || 'No message content specified.'}
                  </div>

                  {/* Metadata Chips */}
                  <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-lg text-[10px] text-slate-500 space-y-1">
                    <div><b>Target:</b> <span className="font-mono text-slate-700">{recipientEmail}</span></div>
                    <div><b>Delivery Mode:</b> <span className="font-semibold text-[#464EB8]">{forceRecipient ? 'Direct Recipient Chat' : 'Test Mode Safe Override'}</span></div>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-2.5 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-500 flex items-center gap-1.5">
                  <span>💬</span>
                  <span><b>Reply Enabled:</b> Replies in Teams automatically log to tracker.</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          3. TAB 2: BATCH REMINDERS CYCLE
         ───────────────────────────────────────────────────────────── */}
      {activeTab === 'batch' && (
        <div className="p-6 space-y-6">
          {/* Pipeline Visual Flow */}
          <div className="bg-slate-50/80 dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
              Automated Task Reminder Pipeline (3-Stage Workflow)
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-2 relative">
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold text-xs">
                  1
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">Scan Database</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Evaluates active deliverables due today or overdue in PostgreSQL across all teams.
                </p>
                <div className="text-[10px] font-mono text-blue-600 dark:text-blue-300 font-semibold bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded inline-block">
                  SELECT FROM tasks
                </div>
              </div>

              <div className="bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-2 relative">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold text-xs">
                  2
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">Build Enterprise Cards</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Composes modern card layouts (zero tables) with milestone tags, ETA chips, and progress bars.
                </p>
                <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-300 font-semibold bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 rounded inline-block">
                  High Contrast Cards
                </div>
              </div>

              <div className="bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-2 relative">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-xs">
                  3
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">Dispatch Teams DMs</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Sends personalized 1:1 DMs via Microsoft Graph API and logs every receipt to audit table.
                </p>
                <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded inline-block">
                  POST /chats/messages
                </div>
              </div>
            </div>
          </div>

          {/* Action Trigger Box */}
          <div className="bg-gradient-to-r from-blue-50/70 to-indigo-50/70 dark:from-blue-950/20 dark:to-indigo-950/20 p-6 rounded-2xl border border-indigo-100 dark:border-indigo-900/40 flex flex-col gap-4">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1 text-left">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Execute Task Reminder Cycle</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
                  Scans deliverables, generates high-contrast enterprise cards for assignees with due or overdue tasks, and sends DMs via Teams bot.
                </p>
              </div>

              <button
                onClick={handleTriggerBatchReminders}
                disabled={batchStatus === 'loading'}
                className="px-6 py-3 bg-[#464EB8] hover:bg-[#39409E] text-white font-semibold text-xs rounded-xl shadow-md hover:shadow-lg shadow-[#464EB8]/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
              >
                {batchStatus === 'loading' ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Processing Reminders Cycle...</span>
                  </>
                ) : batchStatus === 'success' ? (
                  <>
                    <CheckCircle2 size={16} className="text-emerald-300" />
                    <span>Run Another Cycle</span>
                  </>
                ) : batchStatus === 'error' ? (
                  <>
                    <XCircle size={16} className="text-rose-300" />
                    <span>Retry Cycle</span>
                  </>
                ) : (
                  <>
                    <Zap size={16} />
                    <span>{batchTargetEmail.trim() ? `Send Reminder to ${batchTargetEmail.trim()}` : 'Run Full Reminders Cycle Now'}</span>
                  </>
                )}
              </button>
            </div>

            {/* Target Email Option */}
            <div className="pt-3 border-t border-indigo-100/80 dark:border-indigo-900/40 flex flex-col sm:flex-row items-start sm:items-center gap-2.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                Filter Target Employee:
              </label>
              <div className="flex-1 flex gap-2 w-full sm:w-auto">
                <input
                  type="email"
                  value={batchTargetEmail}
                  onChange={(e) => setBatchTargetEmail(e.target.value)}
                  placeholder="Leave empty for all employees, or e.g. lalithbabu@fanamdigital.com"
                  className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#464EB8]/30 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono text-slate-800 dark:text-slate-200"
                />
                {batchTargetEmail && (
                  <button
                    type="button"
                    onClick={() => setBatchTargetEmail('')}
                    className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Batch Result Summary */}
          {batchResult && (
            <div
              className={`p-5 rounded-xl border text-xs ${batchResult.error
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/50 text-rose-900 dark:text-rose-200'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/50 text-emerald-950 dark:text-emerald-200'
                }`}
            >
              <div className="flex items-start gap-3">
                {batchResult.error ? (
                  <XCircle size={20} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-2 w-full">
                  <div className="font-bold text-sm">
                    {batchResult.error ? 'Batch Run Failed' : 'Batch Reminder Cycle Finished'}
                  </div>
                  {batchResult.error ? (
                    <p className="font-mono text-xs">{batchResult.error}</p>
                  ) : (
                    <div className="flex items-center gap-4 flex-wrap text-xs">
                      <span className="px-3 py-1 bg-emerald-100/80 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 rounded-lg font-bold">
                        ✅ {batchResult.sent} Sent
                      </span>
                      <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg font-bold">
                        ⏭️ {batchResult.skipped} Skipped
                      </span>
                      {batchResult.failed! > 0 && (
                        <span className="px-3 py-1 bg-rose-100 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200 rounded-lg font-bold">
                          ❌ {batchResult.failed} Failed
                        </span>
                      )}
                      <span className="text-slate-600 dark:text-slate-300 font-medium">{batchResult.detail}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. TAB 3: REPLY SYNC & POLLING
         ───────────────────────────────────────────────────────────── */}
      {activeTab === 'poll' && (
        <div className="p-6 space-y-5">
          <div className="p-5 bg-slate-50/80 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Poll Microsoft Teams Reply Threads</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Checks all active Teams chat threads dispatched by the bot for recent employee responses and writes remarks into the system.
              </p>
            </div>

            <button
              onClick={handleTriggerPoll}
              disabled={pollStatus === 'loading'}
              className="px-5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-semibold text-xs rounded-xl shadow-sm flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={pollStatus === 'loading' ? 'animate-spin text-[#464EB8]' : ''} />
              <span>{pollStatus === 'loading' ? 'Polling Threads...' : 'Poll Replies Now'}</span>
            </button>
          </div>

          {pollMsg && (
            <div className={`p-3.5 rounded-xl border text-xs font-medium ${pollStatus === 'error' ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-200' : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200'
              }`}>
              {pollMsg}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          5. TAB 4: SCHEDULER & HEALTH
         ───────────────────────────────────────────────────────────── */}
      {activeTab === 'scheduler' && (
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Scheduled Automatic Triggers</div>
            <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800">
                <span className="font-semibold">Morning Kickoff Reminder:</span>
                <span className="font-mono bg-white dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">10:00 AM IST</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800">
                <span className="font-semibold">Evening Progress Check-in:</span>
                <span className="font-mono bg-white dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">04:00 PM IST</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="font-semibold">Reply Polling Frequency:</span>
                <span className="font-mono bg-white dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">Every 5 minutes</span>
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Graph API Bot Config</div>
            <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800">
                <span className="font-semibold">Sender Account:</span>
                <span className="font-mono text-[11px] truncate max-w-[180px] text-slate-800 dark:text-slate-200">{botEmail}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800">
                <span className="font-semibold">Test Mode Active:</span>
                <span className="font-semibold text-amber-700 dark:text-amber-400">{isTestMode ? 'Yes (Redirects)' : 'No (Live Direct)'}</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="font-semibold">Test Override Target:</span>
                <span className="font-mono text-[11px] truncate max-w-[180px] text-slate-800 dark:text-slate-200">{testEmail}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
