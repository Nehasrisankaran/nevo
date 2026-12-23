import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ShieldAlert, Send, Check, X, Sparkles, CheckCircle, ChevronRight
} from 'lucide-react';
import { leaveApi } from '../../services/api';
import { projectManagerService } from '../../services/projectManagerService';

interface ActionCenterWidgetProps {
  className?: string;
  tasks?: any[];
}

export function ActionCenterWidget({ className = '', tasks }: ActionCenterWidgetProps) {
  const queryClient = useQueryClient();
  const [actionTab, setActionTab] = useState<'approvals' | 'risks'>('risks');
  const [actionNotice, setActionNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [processingLeaveId, setProcessingLeaveId] = useState<number | null>(null);

  // Fetch pending leaves
  const { data: pendingLeavesRes = [] } = useQuery({
    queryKey: ['pendingLeaves'],
    queryFn: () => leaveApi.pending().then(res => res.data).catch(() => []),
  });

  // Fetch tasks if not supplied as prop
  const { data: tasksRes } = useQuery({
    queryKey: ['pmAllTasksActionCenter'],
    queryFn: () => projectManagerService.getTasks().then(res => res.data).catch(() => ({ tasks: [] })),
    enabled: !tasks,
  });

  const allTasks = tasks || tasksRes?.tasks || [];
  const pendingLeavesList = Array.isArray(pendingLeavesRes) ? pendingLeavesRes : [];
  const criticalOverdueTasks = allTasks.filter((t: any) =>
    t.eta && new Date(t.eta) < new Date() && !t.status?.toLowerCase().includes('done')
  );
  const totalActionCount = pendingLeavesList.length + criticalOverdueTasks.length;

  const handleApproveLeave = async (id: number, empName: string) => {
    setProcessingLeaveId(id);
    try {
      await leaveApi.approve(id);
      setActionNotice({ text: `Approved leave for ${empName}`, type: 'success' });
      queryClient.invalidateQueries({ queryKey: ['pendingLeaves'] });
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      setActionNotice({ text: err.response?.data?.detail || 'Failed to approve leave', type: 'error' });
      setTimeout(() => setActionNotice(null), 4000);
    } finally {
      setProcessingLeaveId(null);
    }
  };

  const handleRejectLeave = async (id: number, empName: string) => {
    setProcessingLeaveId(id);
    try {
      await leaveApi.reject(id);
      setActionNotice({ text: `Rejected leave for ${empName}`, type: 'success' });
      queryClient.invalidateQueries({ queryKey: ['pendingLeaves'] });
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      setActionNotice({ text: err.response?.data?.detail || 'Failed to reject leave', type: 'error' });
      setTimeout(() => setActionNotice(null), 4000);
    } finally {
      setProcessingLeaveId(null);
    }
  };

  const handleSendReminders = async () => {
    setSendingReminder(true);
    try {
      await projectManagerService.sendReminders();
      setActionNotice({ text: 'MS Teams reminders dispatched successfully!', type: 'success' });
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      setActionNotice({ text: 'Notice: Teams bot offline or service unconfigured', type: 'error' });
      setTimeout(() => setActionNotice(null), 4000);
    } finally {
      setSendingReminder(false);
    }
  };

  return (
    <div className={`bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] flex flex-col justify-between ${className}`}>
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="text-amber-500" size={19} />
              Action Center
            </h2>
            {totalActionCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-red-100 text-red-700">
                {totalActionCount}
              </span>
            )}
          </div>

          <button
            onClick={handleSendReminders}
            disabled={sendingReminder}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-all border border-indigo-200/50 active:scale-95 disabled:opacity-50"
            title="Trigger automated MS Teams reminders for pending items"
          >
            <Send size={11} className={sendingReminder ? 'animate-bounce' : ''} />
            {sendingReminder ? 'Sending...' : 'Nudge Team'}
          </button>
        </div>

        {/* Notice Banner */}
        {actionNotice && (
          <div
            className={`mb-3 p-2.5 rounded-xl text-xs flex items-center justify-between animate-in fade-in duration-300 ${
              actionNotice.type === 'success'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                : 'bg-red-50 border border-red-200 text-red-800'
            }`}
          >
            <span className="truncate pr-2 font-medium">{actionNotice.text}</span>
            <button onClick={() => setActionNotice(null)} className="text-slate-400 hover:text-slate-600">
              <X size={12} />
            </button>
          </div>
        )}

        {/* Action Tabs */}
        <div className="flex border-b border-slate-100 mb-3">
          <button
            onClick={() => setActionTab('risks')}
            className={`pb-2 px-1 text-xs font-semibold border-b-2 transition-all mr-4 ${
              actionTab === 'risks'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Overdue Tasks ({criticalOverdueTasks.length})
          </button>
          <button
            onClick={() => setActionTab('approvals')}
            className={`pb-2 px-1 text-xs font-semibold border-b-2 transition-all ${
              actionTab === 'approvals'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Pending Leaves ({pendingLeavesList.length})
          </button>
        </div>

        {/* Tab Content */}
        <div className="space-y-2.5 overflow-y-auto pr-1 max-h-[260px] custom-scrollbar">
          {actionTab === 'approvals' ? (
            pendingLeavesList.length > 0 ? (
              pendingLeavesList.map((req: any) => (
                <div
                  key={req.id}
                  className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 transition-all flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-800 truncate">
                        {req.employee_name}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-100">
                        {req.leave_type_name}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {req.days}d ({req.start_date} → {req.end_date})
                    </div>
                    {req.reason && (
                      <p className="text-[10px] text-slate-400 italic truncate mt-0.5">
                        "{req.reason.replace(/^(.*attendance\s*sheet\s*-\s*)/i, '').trim() || req.reason}"
                      </p>
                    )}
                  </div>

                  {/* Quick Approve / Reject Buttons */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleApproveLeave(req.id, req.employee_name)}
                      disabled={processingLeaveId === req.id}
                      className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white transition-all border border-emerald-200/60 disabled:opacity-50"
                      title="Approve Leave"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      onClick={() => handleRejectLeave(req.id, req.employee_name)}
                      disabled={processingLeaveId === req.id}
                      className="p-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-600 hover:text-white transition-all border border-red-200/60 disabled:opacity-50"
                      title="Reject Leave"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center text-center py-8 text-slate-400">
                <Sparkles size={24} className="text-emerald-500 mb-2 opacity-60" />
                <p className="text-xs font-semibold text-slate-700">No pending leave requests</p>
                <p className="text-[11px] text-slate-400 mt-0.5">All team requests are processed!</p>
              </div>
            )
          ) : (
            criticalOverdueTasks.length > 0 ? (
              criticalOverdueTasks.slice(0, 6).map((t: any, i: number) => (
                <div
                  key={i}
                  className="p-2.5 rounded-xl border border-red-100 bg-red-50/40 hover:bg-red-50/70 transition-all"
                >
                  <div className="flex justify-between items-start gap-1">
                    <span className="text-xs font-bold text-slate-800 line-clamp-1">
                      {t.task || t.module || 'Unnamed task'}
                    </span>
                    <span className="text-[10px] font-bold text-red-700 px-1.5 py-0.5 rounded bg-red-100 shrink-0">
                      Overdue
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1">
                    <span className="text-indigo-600 font-medium">{t.project}</span>
                    <span>•</span>
                    <span>{t.assignee}</span>
                    <span>•</span>
                    <span className="text-red-600 font-semibold">{t.eta_str || t.eta}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center text-center py-8 text-slate-400">
                <CheckCircle size={24} className="text-emerald-500 mb-2 opacity-60" />
                <p className="text-xs font-semibold text-slate-700">No critical overdue items</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Deliveries are tracking smoothly!</p>
              </div>
            )
          )}
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 flex justify-between items-center text-xs text-slate-500 mt-3">
        <span className="text-[11px]">
          {actionTab === 'approvals' ? 'Leaves' : 'Tasks'} needing review
        </span>
        <Link
          to={actionTab === 'approvals' ? '/leave' : '/tasks'}
          className="font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
        >
          Manage <ChevronRight size={14} />
        </Link>
      </div>
    </div>
  );
}
