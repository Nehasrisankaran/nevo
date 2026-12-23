import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMyPerformance } from '../../hooks/performance/usePerformance';
import { CheckCircle, Clock, Target, Calendar, User, Briefcase, Star, Download, AlertCircle, Activity } from 'lucide-react';
import type { PerformanceReportContext } from '../../types/performance';
import { api } from '../../services/api';
import { toast } from '../../stores/notificationStore';
import { AuditLogModal } from './components/AuditLogModal';

// Format standard date strings
const now = new Date();
const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate());
const defaultStartDate = sixMonthsAgo.toISOString().split('T')[0];
const defaultEndDate = now.toISOString().split('T')[0];

export default function PerformanceDashboardPage() {
  const navigate = useNavigate();
  const [dateRange] = useState({ start_date: defaultStartDate, end_date: defaultEndDate });
  const [isDownloading, setIsDownloading] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);

  const { data, isLoading, error } = useMyPerformance(dateRange);

  const downloadPdf = async () => {
    if (!data) return;
    setIsDownloading(true);
    try {
      const response = await api.get(`/performance/employees/${data.employee.id}/report.pdf`, {
        params: dateRange,
        responseType: 'blob',
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `performance_report_${data.employee.name.replace(/\s+/g, '_')}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      toast.success('Performance report downloaded successfully');
    } catch (err: any) {
      toast.error('Failed to download report PDF');
    } finally {
      setIsDownloading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 w-full animate-pulse">
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl w-full"></div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-28 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>)}
        </div>
        <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-xl w-full"></div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="w-full">
        <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 p-4 rounded-xl border border-red-200 dark:border-red-800/50">
          Failed to load performance data. Please try again later.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {data.status === 'self_review_pending' && data.report_id && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-l-4 border-amber-500 p-4 rounded-r-xl flex items-center justify-between shadow-2xs mb-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="text-amber-500" size={22} />
            <div>
              <h3 className="text-amber-800 dark:text-amber-300 font-semibold text-sm">Self-Review Required</h3>
              <p className="text-amber-600 dark:text-amber-400/90 text-xs">Your manager has initiated a performance review for you. Please submit your self-review to proceed.</p>
            </div>
          </div>
          <button
            onClick={() => navigate(`/performance/reviews/${data.report_id}/self-review`)}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-2xs cursor-pointer active:scale-95"
          >
            Start Self-Review
          </button>
        </div>
      )}

      {data.status === 'employee_acknowledgement_pending' && data.report_id && (
        <div className="bg-blue-50 dark:bg-blue-950/40 border-l-4 border-blue-500 p-4 rounded-r-xl flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-3">
            <AlertCircle className="text-blue-500" size={22} />
            <div>
              <h3 className="text-blue-800 dark:text-blue-300 font-semibold text-sm">Performance Review Needs Acknowledgement</h3>
              <p className="text-blue-600 dark:text-blue-400/90 text-xs">Your manager has submitted your performance review. Please review and acknowledge it.</p>
            </div>
          </div>
          <button
            onClick={() => navigate(`/performance/reviews/${data.report_id}/acknowledgement`)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-2xs cursor-pointer active:scale-95"
          >
            Review & Acknowledge
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">
            My Performance
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Continuous evaluation, goals tracking, and performance insights.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {data.report_id && (
            <button
              onClick={() => setIsAuditModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#131b2e] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-all font-medium text-xs shadow-2xs cursor-pointer active:scale-95"
            >
              <Activity size={15} className="text-blue-600 dark:text-blue-400" />
              <span>Audit Trail</span>
            </button>
          )}
          <button
            onClick={downloadPdf}
            disabled={isDownloading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all font-semibold text-xs shadow-sm hover:shadow cursor-pointer disabled:opacity-50 active:scale-95"
          >
            <Download size={15} />
            <span>{isDownloading ? 'Generating...' : 'Download PDF Report'}</span>
          </button>
        </div>
      </div>

      {/* Header Profile */}
      <ProfileHeader employee={data.employee} reviewPeriod={data.review_period} />

      {/* KPI Cards */}
      <KpiGrid metrics={data.metrics} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Goals & Work Summary */}
        <div className="lg:col-span-2 space-y-6">
          <GoalsSection goals={data.goals} />
          <WorkSummarySection summary={data.work_summary} />
        </div>

        {/* Right Column: AI Insights & Explainability */}
        <div className="space-y-6">
          {data.ai_analysis ? (
            <AIInsightsCard analysis={data.ai_analysis} />
          ) : (
            <div className="bg-white dark:bg-[#131b2e] p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 text-slate-500 dark:text-slate-400 italic text-sm">
              AI Insights are not available for this period.
            </div>
          )}
        </div>
      </div>

      {isAuditModalOpen && data.report_id && (
        <AuditLogModal
          reviewId={data.report_id}
          onClose={() => setIsAuditModalOpen(false)}
        />
      )}
    </div>
  );
}

// Subcomponents

function ProfileHeader({ employee, reviewPeriod }: { employee: PerformanceReportContext['employee'], reviewPeriod: string }) {
  return (
    <div className="bg-white dark:bg-[#131b2e] p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center text-xl font-bold shrink-0 shadow-2xs">
          {employee.name.charAt(0)}
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{employee.name}</h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span className="flex items-center gap-1 font-medium"><Briefcase size={13} className="text-blue-600 dark:text-blue-400" /> {employee.role || 'Employee'}</span>
            {employee.department_name && <span className="flex items-center gap-1 font-medium"><Target size={13} className="text-blue-600 dark:text-blue-400" /> {employee.department_name}</span>}
            {employee.manager_name && <span className="flex items-center gap-1 font-medium"><User size={13} className="text-emerald-600 dark:text-emerald-400" /> {employee.manager_name}</span>}
          </div>
        </div>
      </div>
      <div className="text-left md:text-right">
        <div className="text-xs text-slate-400 flex items-center gap-1.5 md:justify-end">
          <Calendar size={13} /> Review Period
        </div>
        <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5">{reviewPeriod}</div>
      </div>
    </div>
  );
}

function KpiGrid({ metrics }: { metrics: any }) {
  const score = metrics?.score_normalized || 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Official Score Card */}
      <div className="bg-gradient-to-br from-blue-700 via-blue-600 to-blue-900 text-white p-5 rounded-2xl shadow-md flex flex-col justify-between">
        <div>
          <div className="text-blue-100 text-xs font-semibold uppercase tracking-wider mb-1">Official Performance Score</div>
          <div className="text-3xl sm:text-4xl font-extrabold">{score.toFixed(1)} <span className="text-lg font-normal opacity-80">/ 100</span></div>
        </div>
        <div className="text-[11px] text-blue-200 mt-3 pt-2.5 border-t border-blue-500/30">
          Calculated by Fanam PM Engine
        </div>
      </div>

      <KpiCard
        title="Goal Achievement"
        value={`${metrics?.goal_metrics?.goal_completion_rate || 0}%`}
        subtitle={`${metrics?.goal_metrics?.achieved_goals || 0} of ${metrics?.goal_metrics?.total_goals || 0} Goals`}
        icon={<Target className="text-emerald-500" size={18} />}
      />

      <KpiCard
        title="Task Completion"
        value={`${metrics?.task_metrics?.completion_rate || 0}%`}
        subtitle={`${metrics?.task_metrics?.completed_tasks || 0} Tasks Completed`}
        icon={<CheckCircle className="text-blue-500" size={18} />}
      />

      <KpiCard
        title="On-Time Delivery"
        value={`${metrics?.sprint_metrics?.on_time_rate || 0}%`}
        subtitle="Sprint Deliverables"
        icon={<Clock className="text-amber-500" size={18} />}
      />
    </div>
  );
}

function KpiCard({ title, value, subtitle, icon }: any) {
  return (
    <div className="bg-white dark:bg-[#131b2e] p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
      <div className="flex items-start justify-between mb-2">
        <div className="text-slate-500 dark:text-slate-400 font-medium text-xs">{title}</div>
        <div className="p-2 bg-slate-50 dark:bg-slate-800/80 rounded-xl">{icon}</div>
      </div>
      <div>
        <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">{value}</div>
        <div className="text-xs text-slate-400 mt-1">{subtitle}</div>
      </div>
    </div>
  );
}

function GoalsSection({ goals }: { goals: any[] }) {
  if (!goals || goals.length === 0) {
    return (
      <div className="bg-white dark:bg-[#131b2e] p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Current Goals</h2>
        <div className="text-center py-8 text-slate-400 bg-slate-50/60 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-sm">
          No goals have been assigned for this review period.
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#131b2e] p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
      <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
        <Target size={18} className="text-blue-600 dark:text-blue-400" /> Goal Progress
      </h2>
      <div className="space-y-3.5">
        {goals.map((goal: any) => (
          <div key={goal.id} className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-800 transition-colors bg-slate-50/50 dark:bg-slate-900/40">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white text-sm">{goal.title}</h3>
                <span className="text-[10px] font-semibold px-2 py-0.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-full mt-1 inline-block capitalize">{goal.status}</span>
              </div>
              <div className="text-right">
                <span className="text-sm font-bold text-blue-600 dark:text-blue-400">{goal.current_value || 0}%</span>
              </div>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2 mt-2.5 mb-1.5 overflow-hidden">
              <div
                className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, goal.current_value || 0)}%` }}
              ></div>
            </div>

            {goal.description && <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">{goal.description}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function WorkSummarySection({ summary }: { summary: any }) {
  return (
    <div className="bg-white dark:bg-[#131b2e] p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
      <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
        <Briefcase size={18} className="text-blue-600 dark:text-blue-400" /> Overall Work Summary
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <SummaryMetric label="Completed" value={summary?.completed_tasks || 0} color="text-emerald-600 dark:text-emerald-400" />
        <SummaryMetric label="In Progress" value={summary?.in_progress_tasks || 0} color="text-blue-600 dark:text-blue-400" />
        <SummaryMetric label="Pending" value={summary?.pending_tasks || 0} color="text-slate-600 dark:text-slate-400" />
        <SummaryMetric label="Delayed" value={summary?.delayed_tasks || 0} color="text-amber-600 dark:text-amber-400" />
      </div>
    </div>
  );
}

function SummaryMetric({ label, value, color }: any) {
  return (
    <div className="p-3.5 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 text-center">
      <div className={`text-2xl font-extrabold ${color} tabular-nums`}>{value}</div>
      <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider mt-1">{label}</div>
    </div>
  );
}

function AIInsightsCard({ analysis }: { analysis: any }) {
  return (
    <div className="bg-white dark:bg-[#131b2e] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
      <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-blue-800 p-4 text-white">
        <h2 className="font-bold flex items-center gap-2 text-sm">
          <Star size={16} className="text-amber-300" /> AI Performance Analysis
        </h2>
        <p className="text-blue-100 text-[11px] mt-0.5">Evidence-backed analysis generated from Fanam PM metrics.</p>
      </div>

      <div className="p-5 space-y-5">
        <div>
          <h3 className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-2">Executive Summary</h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-900/50 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800">
            {analysis.executive_summary}
          </p>
        </div>

        {analysis.strengths?.length > 0 && (
          <div>
            <h3 className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-2">Strengths</h3>
            <ul className="space-y-2">
              {analysis.strengths.map((s: string, i: number) => (
                <li key={i} className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex items-start gap-2">
                  <CheckCircle size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {analysis.areas_for_attention?.length > 0 && (
          <div>
            <h3 className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-2">Areas for Attention</h3>
            <ul className="space-y-2">
              {analysis.areas_for_attention.map((a: string, i: number) => (
                <li key={i} className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 mt-1.5" />
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
