import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { projectManagerService } from '../../services/projectManagerService';
import { 
  Activity, AlertTriangle, Send, Calendar, BarChart3, FileText, 
  CheckCircle2, Loader2, XCircle, MessageSquare, RefreshCw, 
  ShieldCheck, Mail
} from 'lucide-react';
import TeamsTriggerPanel from './components/TeamsTriggerPanel';

type ReportStatus = 'idle' | 'loading' | 'success' | 'error';

export default function ActivityLogPage() {
  const { data: logRes, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['pmActivityLogs'],
    queryFn: () => projectManagerService.getLogs().then((res) => res.data),
  });

  const logs = logRes?.logs || [];

  // Active filter for logs timeline
  const [logFilter, setLogFilter] = useState<'all' | 'teams' | 'reports' | 'errors'>('all');

  // Email Report trigger states
  const [dailyStatus, setDailyStatus] = useState<ReportStatus>('idle');
  const [weeklyStatus, setWeeklyStatus] = useState<ReportStatus>('idle');
  const [monthlyStatus, setMonthlyStatus] = useState<ReportStatus>('idle');
  const [dailyMsg, setDailyMsg] = useState('');
  const [weeklyMsg, setWeeklyMsg] = useState('');
  const [monthlyMsg, setMonthlyMsg] = useState('');

  const triggerReport = async (
    type: 'daily' | 'weekly' | 'monthly',
    setStatus: (s: ReportStatus) => void,
    setMsg: (m: string) => void
  ) => {
    setStatus('loading');
    setMsg('');
    try {
      let res;
      if (type === 'daily') res = await projectManagerService.triggerDailyReport();
      else if (type === 'weekly') res = await projectManagerService.triggerWeeklyReport();
      else res = await projectManagerService.triggerMonthlyReport();
      setStatus('success');
      setMsg(res.data?.message || 'Report triggered successfully!');
      setTimeout(() => refetch(), 2000);
      setTimeout(() => { setStatus('idle'); setMsg(''); }, 6000);
    } catch (err: any) {
      setStatus('error');
      setMsg(err.response?.data?.detail || err.message || 'Failed to trigger report');
      setTimeout(() => { setStatus('idle'); setMsg(''); }, 8000);
    }
  };

  const reportCards = [
    {
      key: 'daily' as const,
      title: 'Daily Report',
      desc: 'Employee task status summary → PM Manager',
      icon: <Calendar size={18} />,
      gradient: 'from-blue-600 to-blue-700',
      hoverGradient: 'hover:from-blue-700 hover:to-blue-800',
      ringColor: 'ring-blue-500/30',
      bgLight: 'bg-blue-50/60 dark:bg-blue-950/20',
      status: dailyStatus,
      msg: dailyMsg,
      onClick: () => triggerReport('daily', setDailyStatus, setDailyMsg),
    },
    {
      key: 'weekly' as const,
      title: 'Weekly Report',
      desc: 'Project status & risks → PM + Admins',
      icon: <BarChart3 size={18} />,
      gradient: 'from-indigo-600 to-indigo-700',
      hoverGradient: 'hover:from-indigo-700 hover:to-indigo-800',
      ringColor: 'ring-indigo-500/30',
      bgLight: 'bg-indigo-50/60 dark:bg-indigo-950/20',
      status: weeklyStatus,
      msg: weeklyMsg,
      onClick: () => triggerReport('weekly', setWeeklyStatus, setWeeklyMsg),
    },
    {
      key: 'monthly' as const,
      title: 'Monthly Report',
      desc: 'Executive & HR health → Directors',
      icon: <FileText size={18} />,
      gradient: 'from-purple-600 to-purple-700',
      hoverGradient: 'hover:from-purple-700 hover:to-purple-800',
      ringColor: 'ring-purple-500/30',
      bgLight: 'bg-purple-50/60 dark:bg-purple-950/20',
      status: monthlyStatus,
      msg: monthlyMsg,
      onClick: () => triggerReport('monthly', setMonthlyStatus, setMonthlyMsg),
    },
  ];

  // Filter logs based on user tab selection
  const filteredLogs = logs.filter((l: any) => {
    const ev = (l.event || '').toUpperCase();
    const det = (l.detail || '').toUpperCase();
    if (logFilter === 'teams') {
      return ev.includes('TEAMS') || det.includes('TEAMS') || ev.includes('REMINDER') || det.includes('CHAT=');
    }
    if (logFilter === 'reports') {
      return ev.includes('REPORT') || ev.includes('DAILY') || ev.includes('WEEKLY') || ev.includes('MONTHLY');
    }
    if (logFilter === 'errors') {
      return ev.includes('FAIL') || ev.includes('ERROR') || ev.includes('RE-LOGIN') || det.includes('FAIL') || det.includes('ERROR');
    }
    return true;
  });

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Activity Log</h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60 rounded-full flex items-center gap-1">
              <ShieldCheck size={12} /> Audit Trail
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            System audit trail of background runs, syncs, Teams reminders, and manual message triggers
          </p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isLoading || isRefetching}
          className="self-start md:self-auto px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300 font-medium text-sm rounded-lg shadow-sm flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
        >
          <RefreshCw size={14} className={isRefetching ? 'animate-spin' : ''} />
          <span>Refresh Logs</span>
        </button>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          TEAMS MESSAGE TRIGGER & TEST CONTROL PANEL (ENTERPRISE GRADE)
         ───────────────────────────────────────────────────────────── */}
      <TeamsTriggerPanel onActivityTriggered={() => refetch()} />

      {/* ─────────────────────────────────────────────────────────────
          EMAIL REPORT TRIGGERS PANEL
         ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-slate-700 to-slate-800 flex items-center justify-center shadow-sm">
            <Mail size={15} className="text-white" />
          </div>
          <div>
            <h2 className="font-bold text-sm text-slate-900 dark:text-white">Email Report Triggers</h2>
            <p className="text-xs text-slate-400">Manually trigger automated email reports to managers and executives</p>
          </div>
          <span className="ml-auto text-[10px] font-mono bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider">
            Test Mode
          </span>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {reportCards.map((card) => (
            <div key={card.key} className={`rounded-xl border border-slate-100 dark:border-slate-800/80 ${card.bgLight} p-5 flex flex-col justify-between gap-4 transition-all`}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${card.gradient} flex items-center justify-center text-white shadow-sm`}>
                    {card.icon}
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">{card.title}</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{card.desc}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  onClick={card.onClick}
                  disabled={card.status === 'loading'}
                  className={`w-full py-2 px-3 bg-gradient-to-r ${card.gradient} ${card.hoverGradient} text-white font-semibold text-xs rounded-lg shadow-sm hover:shadow transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed focus:outline-none focus:ring-2 ${card.ringColor}`}
                >
                  {card.status === 'loading' ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : card.status === 'success' ? (
                    <>
                      <CheckCircle2 size={13} />
                      <span>Triggered!</span>
                    </>
                  ) : card.status === 'error' ? (
                    <>
                      <XCircle size={13} />
                      <span>Failed</span>
                    </>
                  ) : (
                    <>
                      <Send size={13} />
                      <span>Send Report</span>
                    </>
                  )}
                </button>

                {card.msg && (
                  <p className={`text-[11px] font-medium ${card.status === 'error' ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {card.msg}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          ACTIVITY LOG TIMELINE & AUDIT TRAIL
         ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        {/* Timeline Header & Filter Tabs */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Activity size={18} className="text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-bold text-sm text-slate-900 dark:text-white">Audit Trail Events</h2>
            <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono px-2 py-0.5 rounded-full font-semibold">
              {filteredLogs.length} events
            </span>
          </div>

          {/* Filters */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg text-xs">
            <button
              onClick={() => setLogFilter('all')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                logFilter === 'all'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setLogFilter('teams')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
                logFilter === 'teams'
                  ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MessageSquare size={12} />
              <span>Teams</span>
            </button>
            <button
              onClick={() => setLogFilter('reports')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                logFilter === 'reports'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Reports
            </button>
            <button
              onClick={() => setLogFilter('errors')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                logFilter === 'errors'
                  ? 'bg-rose-600 text-white shadow-sm font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Failures
            </button>
          </div>
        </div>

        {/* Timeline Content */}
        <div className="p-6">
          {isLoading ? (
            <div className="p-8 text-center animate-pulse space-y-4">
              <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/4 mx-auto"></div>
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3 mx-auto"></div>
            </div>
          ) : error ? (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl p-6 text-center">
              <AlertTriangle size={32} className="text-red-500 mx-auto mb-2" />
              <p className="text-red-700 dark:text-red-400 font-semibold mb-2">Unable to load activity logs.</p>
              <button
                onClick={() => refetch()}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium"
              >
                Retry
              </button>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-12 text-center">
              <Activity size={40} className="text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">No matching activities found</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                {logFilter !== 'all' ? 'Try selecting "All" to view all recorded events.' : 'System activities will be logged here.'}
              </p>
            </div>
          ) : (
            <div className="relative border-l-2 border-slate-200 dark:border-slate-800 ml-4 space-y-6">
              {filteredLogs.map((l: any, idx: number) => {
                const isTeams = l.event?.includes('TEAMS') || l.detail?.includes('TEAMS') || l.detail?.includes('chat=');
                const isError = l.event?.includes('FAIL') || l.event?.includes('ERROR') || l.event?.includes('RE-LOGIN');
                const isManual = l.event?.includes('[MANUAL_TEST_TRIGGER]');

                return (
                  <div key={idx} className="relative pl-6">
                    {/* Event Node Dot */}
                    <div
                      className={`absolute -left-[9px] top-1 w-4 h-4 rounded-full ring-4 ring-white dark:ring-[#131b2e] ${
                        isError
                          ? 'bg-rose-500'
                          : isTeams
                          ? 'bg-indigo-600'
                          : 'bg-blue-600'
                      }`}
                    ></div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 dark:text-white text-sm">{l.event}</span>
                        {isTeams && (
                          <span className="text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60 px-1.5 py-0.2 rounded">
                            Teams
                          </span>
                        )}
                        {isManual && (
                          <span className="text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60 px-1.5 py-0.2 rounded">
                            Manual Trigger
                          </span>
                        )}
                        {isError && (
                          <span className="text-[10px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 px-1.5 py-0.2 rounded">
                            Failed
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono text-slate-400 dark:text-slate-500">{l.timestamp}</span>
                    </div>

                    {l.detail && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 font-mono bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 break-all mt-1.5">
                        {l.detail}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
