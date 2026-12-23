import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { toast, confirmDialog } from '../../stores/notificationStore';

export default function EmployeeAcknowledgementPage() {
  const { reviewId } = useParams<{ reviewId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [comment, setComment] = useState('');

  const { data: review, isLoading: loadingReview } = useQuery({
    queryKey: ['review', reviewId],
    queryFn: async () => {
      const { data } = await api.get(`/performance/reviews/${reviewId}`);
      return data;
    }
  });

  const { data: context, isLoading: loadingContext } = useQuery({
    queryKey: ['performance', 'employee', review?.employee_id, review?.period_start, review?.period_end],
    queryFn: async () => {
      const { data } = await api.get(`/performance/employees/${review.employee_id}`, {
        params: { start_date: review.period_start, end_date: review.period_end, report_id: review.id }
      });
      return data;
    },
    enabled: !!review
  });

  const { data: managerReview, isLoading: loadingManagerReview, error: managerReviewError } = useQuery({
    queryKey: ['manager-review', reviewId],
    queryFn: async () => {
      const { data } = await api.get(`/performance/reviews/${reviewId}/manager-review`);
      return data;
    },
    enabled: !!review,
    retry: false
  });

  const { data: acknowledgement, isLoading: loadingAck } = useQuery({
    queryKey: ['employee-acknowledgement', reviewId],
    queryFn: async () => {
      const { data } = await api.get(`/performance/reviews/${reviewId}/employee-acknowledgement`);
      return data;
    },
    enabled: !!review
  });

  useEffect(() => {
    if (acknowledgement?.comment) {
      setComment(acknowledgement.comment);
    }
  }, [acknowledgement]);

  const acknowledgeMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/performance/reviews/${reviewId}/employee-acknowledge`, { comment });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['review', reviewId] });
      queryClient.invalidateQueries({ queryKey: ['employee-acknowledgement', reviewId] });
      toast.success('Review acknowledged successfully');
    },
    onError: (err: any) => {
      toast.error('Error acknowledging review: ' + (err.response?.data?.detail || err.message));
    }
  });

  if (loadingReview || loadingContext || loadingManagerReview || loadingAck) {
    return <div className="p-8">Loading appraisal context...</div>;
  }
  
  if (managerReviewError) {
    return (
      <div className="p-8 text-red-600 bg-red-50 border border-red-200 rounded m-6">
        <h2 className="text-lg font-bold">Access Denied</h2>
        <p>The manager assessment is not yet available for you to review or you do not have permission.</p>
        <button onClick={() => navigate(-1)} className="mt-4 px-4 py-2 bg-white border border-red-200 rounded text-red-700 hover:bg-red-50">Go Back</button>
      </div>
    );
  }

  const isAcknowledged = review?.status === 'employee_acknowledged' || review?.status === 'hr_review_pending' || review?.status === 'finalized' || review?.status === 'closed';
  const canAcknowledge = review?.status === 'employee_acknowledgement_pending';
  const aiDraft = managerReview?.ai_draft?.draft;

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">Performance Review</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Review Period: {review?.period_start} to {review?.period_end}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/60 uppercase tracking-wider">
            {review?.status.replace(/_/g, ' ')}
          </span>
          <button 
            onClick={() => navigate(-1)}
            className="px-4 py-1.5 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
          >
            Back
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="bg-slate-50/80 dark:bg-slate-900/60 px-6 py-4 border-b border-slate-200/80 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">Manager Assessment</h2>
        </div>
        <div className="p-6 space-y-5">
          {managerReview?.strengths && (
            <div>
              <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Strengths</h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">{managerReview.strengths}</p>
            </div>
          )}
          {managerReview?.areas_for_improvement && (
            <div>
              <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Areas for Improvement</h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">{managerReview.areas_for_improvement}</p>
            </div>
          )}
          {managerReview?.performance_comments && (
            <div>
              <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Performance Comments</h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">{managerReview.performance_comments}</p>
            </div>
          )}
          {managerReview?.development_recommendations && (
            <div>
              <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Development Recommendations</h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">{managerReview.development_recommendations}</p>
            </div>
          )}
          {managerReview?.recommended_objectives && (
            <div>
              <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Recommended Objectives</h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">{managerReview.recommended_objectives}</p>
            </div>
          )}
          {managerReview?.manager_rating != null && (
            <div className="pt-2">
              <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Manager Rating</h3>
              <p className="mt-1 text-3xl font-extrabold text-blue-600 dark:text-blue-400">{managerReview.manager_rating}</p>
            </div>
          )}
        </div>
      </div>

      {aiDraft && (
        <div className="bg-blue-50/70 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/50 rounded-2xl shadow-xs overflow-hidden">
          <div className="bg-blue-100/70 dark:bg-blue-900/40 px-6 py-4 border-b border-blue-200/80 dark:border-blue-800/60 flex items-center gap-2">
            <svg className="w-5 h-5 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
            <h2 className="text-sm font-bold text-blue-950 dark:text-blue-200 uppercase tracking-wider">AI-Assisted Appraisal (Reference)</h2>
          </div>
          <div className="p-6 space-y-4 text-xs sm:text-sm text-blue-950 dark:text-blue-100 leading-relaxed">
            <div>
              <h3 className="font-bold text-blue-900 dark:text-blue-300 text-xs uppercase tracking-wider">Executive Summary</h3>
              <p className="mt-1.5 opacity-90">{aiDraft.executive_summary}</p>
            </div>
            {aiDraft.performance_overview && (
              <div>
                <h3 className="font-bold text-blue-900 dark:text-blue-300 text-xs uppercase tracking-wider">Performance Overview</h3>
                <p className="mt-1.5 opacity-90">{aiDraft.performance_overview}</p>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs p-6">
          <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-4">Objective Performance</h3>
          <ul className="text-xs sm:text-sm space-y-2.5 text-slate-700 dark:text-slate-300">
            <li className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <span>Completed Tasks</span>
              <strong className="text-slate-900 dark:text-white">{context?.work_summary?.completed_tasks ?? 0}</strong>
            </li>
            <li className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <span>In Progress Tasks</span>
              <strong className="text-slate-900 dark:text-white">{context?.work_summary?.in_progress_tasks ?? 0}</strong>
            </li>
            <li className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <span>Projects Involved</span>
              <strong className="text-slate-900 dark:text-white">{context?.work_summary?.total_projects ?? 0}</strong>
            </li>
            <li className="flex justify-between pt-2">
              <span className="font-bold text-slate-900 dark:text-white">System Score</span>
              <span className="font-extrabold text-blue-600 dark:text-blue-400">{context?.metrics?.overall_score?.toFixed(1) || 'N/A'}</span>
            </li>
          </ul>
        </div>

        <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs p-6">
          <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-4">Goals Snapshot</h3>
          {context?.goals?.length === 0 && <p className="text-xs text-slate-400">No active goals</p>}
          <ul className="text-xs sm:text-sm space-y-2.5">
            {context?.goals?.map((g: any) => (
              <li key={g.id} className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                <div className="font-medium text-slate-900 dark:text-white">{g.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex justify-between mt-1.5">
                  <span>Progress: {(g.current_value / (g.target_value || 1) * 100).toFixed(0)}%</span>
                  <span className="capitalize text-blue-600 dark:text-blue-400 font-medium">{g.status.replace(/_/g, ' ')}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="bg-slate-50/80 dark:bg-slate-900/60 px-6 py-4 border-b border-slate-200/80 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">Employee Acknowledgement</h2>
        </div>
        <div className="p-6">
          {isAcknowledged ? (
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-bold text-emerald-800 dark:text-emerald-300">Review Acknowledged</h3>
                <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                  You acknowledged this performance review on {new Date(acknowledgement?.acknowledged_at || review?.acknowledged_at).toLocaleString()}.
                </p>
                {comment && (
                  <div className="mt-4 p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-emerald-200 dark:border-emerald-900/40 text-slate-800 dark:text-slate-200 text-xs sm:text-sm">
                    <strong className="block text-slate-900 dark:text-white mb-1">Your comment:</strong>
                    <p className="leading-relaxed">{comment}</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-blue-50/70 dark:bg-blue-950/40 p-4 rounded-xl border border-blue-100 dark:border-blue-900/50 text-xs text-blue-800 dark:text-blue-300">
                <p><strong>Note:</strong> Acknowledgement means you have received and reviewed this performance assessment. It does <em>not</em> necessarily mean you agree with every manager assessment or rating.</p>
              </div>
              
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Optional Comment</label>
                <textarea
                  className="w-full border-slate-200 dark:border-slate-700 rounded-xl shadow-2xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 min-h-[90px] p-3 border disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-400"
                  placeholder="Add any comments or thoughts regarding your review here..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={!canAcknowledge || acknowledgeMutation.isPending}
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <input 
                  type="checkbox" 
                  id="ack-check"
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                  disabled={!canAcknowledge || acknowledgeMutation.isPending}
                />
                <label htmlFor="ack-check" className="text-xs text-slate-800 dark:text-slate-200 font-medium cursor-pointer">
                  I have reviewed this performance assessment.
                </label>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                <button
                  onClick={async () => {
                    const check = document.getElementById('ack-check') as HTMLInputElement;
                    if (!check?.checked) {
                      toast.warning('Please check the box to confirm you have reviewed the assessment.');
                      return;
                    }
                    const confirmed = await confirmDialog({
                      title: 'Acknowledge Review?',
                      message: 'Submit acknowledgement? This action cannot be undone.',
                      confirmText: 'Acknowledge Review',
                      type: 'warning'
                    });
                    if (confirmed) {
                      acknowledgeMutation.mutate();
                    }
                  }}
                  disabled={!canAcknowledge || acknowledgeMutation.isPending}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {acknowledgeMutation.isPending ? 'Submitting...' : 'Acknowledge Review'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
