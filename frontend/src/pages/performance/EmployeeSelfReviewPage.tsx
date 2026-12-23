import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { toast, confirmDialog } from '../../stores/notificationStore';

export default function EmployeeSelfReviewPage() {
  const { reviewId } = useParams<{ reviewId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [formData, setFormData] = useState({
    key_accomplishments: '',
    major_contributions: '',
    challenges_faced: '',
    goals_achieved: '',
    goals_not_achieved: '',
    learning_development: '',
    support_required: '',
    future_objectives: '',
    employee_comments: ''
  });

  const { data: review, isLoading: loadingReview } = useQuery({
    queryKey: ['review', reviewId],
    queryFn: async () => {
      const { data } = await api.get(`/performance/reviews/${reviewId}`);
      return data;
    }
  });

  // Dynamic context for the performance period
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

  const { data: selfReview } = useQuery({
    queryKey: ['self-review', reviewId],
    queryFn: async () => {
      try {
        const { data } = await api.get(`/performance/reviews/${reviewId}/self-review`);
        return data;
      } catch (error: any) {
        if (error.response?.status === 404) return null;
        throw error;
      }
    },
    enabled: !!review && ['self_review_pending', 'self_review_submitted', 'manager_review_pending', 'manager_review_submitted', 'employee_acknowledgement_pending', 'employee_acknowledged', 'hr_review_pending', 'finalized', 'closed'].includes(review.status),
    retry: false
  });

  useEffect(() => {
    if (selfReview) {
      setFormData({
        key_accomplishments: selfReview.key_accomplishments || '',
        major_contributions: selfReview.major_contributions || '',
        challenges_faced: selfReview.challenges_faced || '',
        goals_achieved: selfReview.goals_achieved || '',
        goals_not_achieved: selfReview.goals_not_achieved || '',
        learning_development: selfReview.learning_development || '',
        support_required: selfReview.support_required || '',
        future_objectives: selfReview.future_objectives || '',
        employee_comments: selfReview.employee_comments || ''
      });
    }
  }, [selfReview]);

  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      await api.put(`/performance/reviews/${reviewId}/self-review`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['self-review', reviewId] });
      toast.success('Draft saved successfully');
    },
    onError: (err: any) => {
      toast.error('Error saving draft: ' + (err.response?.data?.detail || err.message));
    }
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/performance/reviews/${reviewId}/self-review/submit`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['review', reviewId] });
      queryClient.invalidateQueries({ queryKey: ['self-review', reviewId] });
      toast.success('Self-review submitted successfully');
    },
    onError: (err: any) => {
      toast.error('Error submitting review: ' + (err.response?.data?.detail || err.message));
    }
  });

  const handleSave = () => {
    saveMutation.mutate(formData);
  };

  const handleSubmit = async () => {
    const confirmed = await confirmDialog({
      title: 'Submit Self-Review?',
      message: 'Once submitted, your self-review cannot normally be edited. Are you sure you want to submit?',
      confirmText: 'Submit Review',
      type: 'warning'
    });
    if (confirmed) {
      try {
        await saveMutation.mutateAsync(formData);
        submitMutation.mutate();
      } catch (e) {
        // Error is handled by saveMutation's onError
      }
    }
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const generateAiMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/performance/reviews/${reviewId}/self-review/ai-draft`);
      return data;
    },
    onSuccess: (data) => {
      setFormData(prev => ({
        ...prev,
        key_accomplishments: data.key_accomplishments || prev.key_accomplishments,
        major_contributions: data.major_contributions || prev.major_contributions,
        challenges_faced: data.challenges_faced || prev.challenges_faced,
        goals_achieved: data.goals_achieved || prev.goals_achieved,
        goals_not_achieved: data.goals_not_achieved || prev.goals_not_achieved,
        learning_development: data.learning_development || prev.learning_development,
        support_required: data.support_required || prev.support_required,
        future_objectives: data.future_objectives || prev.future_objectives,
        employee_comments: data.employee_comments || prev.employee_comments
      }));
      toast.success('AI Draft generated successfully! Please review before saving.', 'AI Draft Generated');
    },
    onError: (err: any) => {
      toast.error('Error generating AI draft: ' + (err.response?.data?.detail || err.message));
    }
  });

  if (loadingReview || loadingContext) {
    return (
      <div className="space-y-6 animate-pulse w-full">
        <div className="h-20 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
          <div className="md:col-span-2 h-96 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
        </div>
      </div>
    );
  }

  const isEditable = review?.status === 'self_review_pending';

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">Employee Self Review</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
            <span>Period: {review?.period_start} to {review?.period_end}</span>
            <span>•</span>
            <span>Status: <span className="font-semibold text-blue-600 dark:text-blue-400 uppercase text-xs tracking-wider">{review?.status?.replace(/_/g, ' ')}</span></span>
          </p>
        </div>
        <button 
          onClick={() => navigate(-1)}
          className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors font-medium cursor-pointer"
        >
          Back
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Context (Read-only) */}
        <div className="lg:col-span-1 space-y-5">
          <div className="bg-white dark:bg-[#131b2e] p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
            <h2 className="font-bold text-sm text-slate-900 dark:text-white mb-3 border-b border-slate-100 dark:border-slate-800 pb-2">Official Fanam PM Metrics</h2>
            
            <div className="mb-4">
              <h3 className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Work Summary</h3>
              <ul className="text-xs sm:text-sm mt-2 space-y-1.5 text-slate-700 dark:text-slate-300">
                <li className="flex justify-between"><span>Completed Tasks:</span> <strong className="text-slate-900 dark:text-white">{context?.work_summary?.completed_tasks ?? 0}</strong></li>
                <li className="flex justify-between"><span>In Progress:</span> <strong className="text-slate-900 dark:text-white">{context?.work_summary?.in_progress_tasks ?? 0}</strong></li>
                <li className="flex justify-between"><span>Projects:</span> <strong className="text-slate-900 dark:text-white">{context?.work_summary?.total_projects ?? 0}</strong></li>
              </ul>
            </div>

            <div className="mb-4">
              <h3 className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Goals</h3>
              {context?.goals?.length === 0 && <p className="text-xs text-slate-400 mt-1">No active goals</p>}
              <ul className="text-xs sm:text-sm mt-2 space-y-2">
                {context?.goals?.map((g: any) => (
                  <li key={g.id} className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                    <div className="font-medium text-slate-800 dark:text-slate-200">{g.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex justify-between mt-1">
                      <span>Progress: {(g.current_value / (g.target_value || 1) * 100).toFixed(0)}%</span>
                      <span className="capitalize text-blue-600 dark:text-blue-400 font-medium">{g.status?.replace(/_/g, ' ')}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            
            <div>
              <h3 className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Performance Score</h3>
              <div className="mt-1.5 text-3xl font-extrabold text-blue-600 dark:text-blue-400">
                {context?.metrics?.overall_score?.toFixed(1) || 'N/A'}
              </div>
            </div>
          </div>
          
          {context?.ai_analysis && (
            <div className="bg-white dark:bg-[#131b2e] p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
              <h2 className="font-bold text-sm text-blue-600 dark:text-blue-400 mb-3 border-b border-slate-100 dark:border-slate-800 pb-2">AI-Assisted Insights</h2>
              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {context.ai_analysis.executive_summary}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Self Review Form */}
        <div className="lg:col-span-2">
          <div className="bg-white dark:bg-[#131b2e] p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-blue-50 dark:bg-blue-950/40 p-4 rounded-xl border border-blue-100 dark:border-blue-900/50">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Your Self Assessment</h2>
                <p className="text-xs text-blue-600 dark:text-blue-400 mt-0.5">Let AI draft your review based on your actual completed tasks!</p>
              </div>
              {isEditable && (
                <button 
                  onClick={() => generateAiMutation.mutate()}
                  disabled={generateAiMutation.isPending || submitMutation.isPending}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                  title="Auto-fill with AI based on your tasks"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                  {generateAiMutation.isPending ? 'Drafting...' : 'Auto-Generate with AI'}
                </button>
              )}
            </div>
            
            {/* Form Fields */}
            {[
              { id: 'key_accomplishments', label: 'Key Accomplishments' },
              { id: 'major_contributions', label: 'Major Contributions' },
              { id: 'challenges_faced', label: 'Challenges Faced' },
              { id: 'goals_achieved', label: 'Goals Achieved' },
              { id: 'goals_not_achieved', label: 'Goals Not Achieved' },
              { id: 'learning_development', label: 'Learning / Development' },
              { id: 'support_required', label: 'Support Required' },
              { id: 'future_objectives', label: 'Future Objectives' },
              { id: 'employee_comments', label: 'Employee Comments' },
            ].map(field => (
              <div key={field.id}>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{field.label}</label>
                <textarea
                  className="w-full border-slate-200 dark:border-slate-700 rounded-xl shadow-2xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 min-h-[110px] p-3.5 border disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-400 transition-colors"
                  value={(formData as any)[field.id]}
                  onChange={(e) => handleChange(field.id, e.target.value)}
                  disabled={!isEditable || submitMutation.isPending}
                  placeholder={`Enter your ${field.label.toLowerCase()}...`}
                />
              </div>
            ))}
            
            {/* Actions */}
            {isEditable && (
              <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={handleSave}
                  disabled={saveMutation.isPending || submitMutation.isPending}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs sm:text-sm rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {saveMutation.isPending ? 'Saving...' : 'Save Draft'}
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={saveMutation.isPending || submitMutation.isPending}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitMutation.isPending ? 'Submitting...' : 'Submit Self Review'}
                </button>
              </div>
            )}
            
            {!isEditable && review?.status !== 'draft' && review?.status !== 'open' && (
              <div className="mt-4 p-3.5 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs rounded-xl border border-amber-200 dark:border-amber-900/50">
                This self-review has been submitted and is no longer editable.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
