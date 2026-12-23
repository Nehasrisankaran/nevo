import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { toast, confirmDialog } from '../../stores/notificationStore';

export default function EmployeeManagerReviewPage() {
  const { reviewId } = useParams<{ reviewId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [formData, setFormData] = useState({
    strengths: '',
    areas_for_improvement: '',
    performance_comments: '',
    goal_assessment: '',
    development_recommendations: '',
    recommended_objectives: '',
    manager_rating: ''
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
      const { data } = await api.get(`/performance/reviews/${reviewId}/self-review`);
      return data;
    },
    enabled: !!review
  });

  const { data: managerReview, isLoading: loadingManagerReview } = useQuery({
    queryKey: ['manager-review', reviewId],
    queryFn: async () => {
      const { data } = await api.get(`/performance/reviews/${reviewId}/manager-review`);
      return data;
    },
    enabled: !!review
  });

  useEffect(() => {
    if (managerReview) {
      setFormData({
        strengths: managerReview.strengths || '',
        areas_for_improvement: managerReview.areas_for_improvement || '',
        performance_comments: managerReview.performance_comments || '',
        goal_assessment: managerReview.goal_assessment || '',
        development_recommendations: managerReview.development_recommendations || '',
        recommended_objectives: managerReview.recommended_objectives || '',
        manager_rating: managerReview.manager_rating ? String(managerReview.manager_rating) : ''
      });
    }
  }, [managerReview]);

  const saveMutation = useMutation({
    mutationFn: async (data: any) => {
      // Convert rating back to float if present
      const payload = { ...data };
      if (payload.manager_rating) {
        payload.manager_rating = parseFloat(payload.manager_rating);
      } else {
        payload.manager_rating = null;
      }
      await api.put(`/performance/reviews/${reviewId}/manager-review`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['manager-review', reviewId] });
      toast.success('Draft saved successfully');
    },
    onError: (err: any) => {
      toast.error('Error saving draft: ' + (err.response?.data?.detail || err.message));
    }
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/performance/reviews/${reviewId}/manager-review/submit`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['review', reviewId] });
      queryClient.invalidateQueries({ queryKey: ['manager-review', reviewId] });
      toast.success('Manager review submitted successfully');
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
      title: 'Submit Manager Review?',
      message: 'Once submitted, your manager review cannot normally be edited. Are you sure you want to submit?',
      confirmText: 'Submit Review',
      type: 'warning'
    });
    if (confirmed) {
      submitMutation.mutate();
    }
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const generateAiMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/performance/reviews/${reviewId}/manager-review/ai-draft?force_regenerate=true`);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['manager-review', reviewId] });
      toast.success('AI Draft generated successfully', 'AI Draft Generated');
    },
    onError: (err: any) => {
      toast.error('Error generating AI draft: ' + (err.response?.data?.detail || err.message));
    }
  });

  const aiDraft = managerReview?.ai_draft?.draft;

  if (loadingReview || loadingContext || loadingManagerReview) {
    return (
      <div className="space-y-6 animate-pulse w-full">
        <div className="h-16 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
        <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
      </div>
    );
  }

  const isEditable = review?.status === 'manager_review_pending' || review?.status === 'self_review_submitted';

  return (
    <div className="space-y-6 w-full">
      <div className="flex items-center justify-between">
        <button 
          onClick={() => navigate(-1)}
          className="px-4 py-2 bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs transition-colors print:hidden flex items-center gap-2 font-medium text-xs sm:text-sm cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          Back to Dashboard
        </button>
      </div>

      <div className="bg-white dark:bg-[#131b2e] shadow-xs print:shadow-none p-6 md:p-8 border border-slate-200/90 dark:border-slate-800 rounded-2xl">
        {/* Document Header */}
        <div className="border-b-2 border-slate-100 dark:border-slate-800 pb-6 mb-8">
           <div className="flex justify-between items-start mb-4">
             <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white uppercase tracking-wider">Performance Appraisal</h1>
           </div>
           
           <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs sm:text-sm">
              <div>
                <span className="block text-slate-400 dark:text-slate-500 uppercase text-[11px] font-bold tracking-wider mb-1">Employee Name</span>
                <span className="font-semibold text-slate-900 dark:text-white">{context?.employee?.name || 'N/A'}</span>
              </div>
              <div>
                <span className="block text-slate-400 dark:text-slate-500 uppercase text-[11px] font-bold tracking-wider mb-1">Review Period</span>
                <span className="font-semibold text-slate-900 dark:text-white">{review?.period_start} to {review?.period_end}</span>
              </div>
              <div>
                <span className="block text-slate-400 dark:text-slate-500 uppercase text-[11px] font-bold tracking-wider mb-1">System Score</span>
                <span className="font-extrabold text-blue-600 dark:text-blue-400 text-lg">{context?.metrics?.overall_score?.toFixed(1) || 'N/A'}</span>
              </div>
              <div>
                <span className="block text-slate-400 dark:text-slate-500 uppercase text-[11px] font-bold tracking-wider mb-1">Document Status</span>
                <span className="font-semibold text-amber-600 dark:text-amber-400 uppercase text-xs tracking-wider">{review?.status?.replace(/_/g, ' ')}</span>
              </div>
           </div>
        </div>

        {/* Part 1: Official PM Metrics */}
        <div className="mb-10">
           <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-2 mb-4 flex items-center gap-2">
             <span className="bg-blue-600 text-white w-5 h-5 flex items-center justify-center rounded-full text-[10px] font-bold">I</span>
             System Metrics Overview
           </h2>
           
           <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
             <div className="bg-slate-50/70 dark:bg-slate-900/60 p-4 border border-slate-200/80 dark:border-slate-800 rounded-xl">
                <span className="block text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">Task Delivery</span>
                <ul className="text-xs sm:text-sm space-y-1 text-slate-700 dark:text-slate-300">
                  <li className="flex justify-between"><span>Completed:</span> <strong className="text-slate-900 dark:text-white">{context?.metrics?.task_metrics?.completed_tasks || 0}</strong></li>
                  <li className="flex justify-between"><span>In Progress:</span> <strong className="text-slate-900 dark:text-white">{((context?.metrics?.task_metrics?.assigned_tasks || 0) - (context?.metrics?.task_metrics?.completed_tasks || 0))}</strong></li>
                </ul>
             </div>
             <div className="bg-slate-50/70 dark:bg-slate-900/60 p-4 border border-slate-200/80 dark:border-slate-800 rounded-xl">
                <span className="block text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">Projects</span>
                <div className="text-2xl font-extrabold text-blue-600 dark:text-blue-400">{context?.metrics?.project_metrics?.projects_contributed || 0}</div>
             </div>
             <div className="bg-slate-50/70 dark:bg-slate-900/60 p-4 border border-slate-200/80 dark:border-slate-800 rounded-xl">
                <span className="block text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">Goals</span>
                <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium">
                  {context?.metrics?.goal_metrics?.total_goals ? `${context.metrics.goal_metrics.achieved_goals} / ${context.metrics.goal_metrics.total_goals} Achieved` : 'No tracked goals'}
                </div>
             </div>
           </div>
        </div>

        {/* Part 2: Employee Self-Assessment */}
        {selfReview && (
          <div className="mb-10">
             <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-2 mb-4 flex items-center gap-2">
               <span className="bg-blue-600 text-white w-5 h-5 flex items-center justify-center rounded-full text-[10px] font-bold">II</span>
               Employee Self-Assessment
             </h2>
             <div className="space-y-4">
               {[
                 { key: 'key_accomplishments', label: 'Key Accomplishments' },
                 { key: 'major_contributions', label: 'Major Contributions' },
                 { key: 'challenges_faced', label: 'Challenges Faced' },
                 { key: 'goals_achieved', label: 'Goals Achieved' },
                 { key: 'goals_not_achieved', label: 'Goals Not Achieved' },
                 { key: 'learning_development', label: 'Learning & Development' },
                 { key: 'support_required', label: 'Support Required' },
                 { key: 'future_objectives', label: 'Future Objectives' },
                 { key: 'employee_comments', label: 'Additional Comments' }
               ].map(field => {
                 const value = (selfReview as any)[field.key];
                 if (!value) return null;
                 return (
                   <div key={field.key} className="pl-4 border-l-2 border-blue-500 bg-slate-50/50 dark:bg-slate-900/40 p-3 rounded-r-xl">
                     <span className="font-bold block text-xs text-slate-900 dark:text-white mb-1">{field.label}</span>
                     <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed text-xs sm:text-sm">{value}</p>
                   </div>
                 );
               })}
             </div>
          </div>
        )}

        {/* Part 3: AI Assistant Draft */}
        <div className="mb-10 bg-blue-50/60 dark:bg-blue-950/40 p-5 rounded-2xl border border-blue-100 dark:border-blue-900/50 print:hidden">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
             <h2 className="text-sm font-bold text-blue-900 dark:text-blue-200 uppercase tracking-wider flex items-center gap-2">
               <svg className="w-4 h-4 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
               AI Manager Assistant
             </h2>
             {isEditable && (
               <button 
                 onClick={() => generateAiMutation.mutate()}
                 disabled={generateAiMutation.isPending}
                 className="text-xs px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 shadow-xs cursor-pointer"
               >
                 {generateAiMutation.isPending ? 'Analyzing Data...' : (aiDraft ? 'Regenerate Analysis' : 'Run AI Analysis')}
               </button>
             )}
          </div>
          
          {!aiDraft ? (
            <p className="text-xs sm:text-sm text-blue-600/80 dark:text-blue-300/80 italic text-center py-4">Click run to generate an evidence-backed analysis to assist your evaluation.</p>
          ) : (
            <div className="space-y-4 text-xs sm:text-sm text-blue-950 dark:text-blue-100">
              <p className="font-medium leading-relaxed bg-white/70 dark:bg-slate-900/70 p-3.5 rounded-xl border border-blue-100 dark:border-blue-900/50">{aiDraft.executive_summary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                {aiDraft.key_strengths?.length > 0 && (
                  <div className="bg-white/70 dark:bg-slate-900/70 p-3.5 rounded-xl border border-blue-100 dark:border-blue-900/50">
                    <h3 className="font-bold text-blue-900 dark:text-blue-300 border-b border-blue-100 dark:border-blue-900/50 pb-1 mb-2 text-xs uppercase tracking-wider">Key Strengths</h3>
                    <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {aiDraft.key_strengths.map((s: any, i: number) => <li key={i} className="leading-relaxed">{s.observation}</li>)}
                    </ul>
                  </div>
                )}
                {aiDraft.areas_for_development?.length > 0 && (
                  <div className="bg-white/70 dark:bg-slate-900/70 p-3.5 rounded-xl border border-blue-100 dark:border-blue-900/50">
                    <h3 className="font-bold text-blue-900 dark:text-blue-300 border-b border-blue-100 dark:border-blue-900/50 pb-1 mb-2 text-xs uppercase tracking-wider">Areas for Growth</h3>
                    <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {aiDraft.areas_for_development.map((s: any, i: number) => <li key={i} className="leading-relaxed">{s.observation}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Part 4: Official Manager Evaluation */}
        <div className="mb-6">
           <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-2 mb-4 flex items-center gap-2">
             <span className="bg-blue-600 text-white w-5 h-5 flex items-center justify-center rounded-full text-[10px] font-bold">III</span>
             Official Manager Evaluation
           </h2>
           
           <div className="space-y-4">
             {[
               { id: 'strengths', label: 'Observed Strengths' },
               { id: 'areas_for_improvement', label: 'Areas for Improvement' },
               { id: 'performance_comments', label: 'General Performance Comments' },
               { id: 'goal_assessment', label: 'Goal Assessment' },
               { id: 'development_recommendations', label: 'Development Recommendations' },
               { id: 'recommended_objectives', label: 'Recommended Future Objectives' },
             ].map(field => (
               <div key={field.id}>
                 <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{field.label}</label>
                 <textarea
                   className="w-full border-slate-200 dark:border-slate-700 rounded-xl shadow-2xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 min-h-[110px] p-3.5 border disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-400 transition-colors"
                   value={(formData as any)[field.id]}
                   onChange={(e) => handleChange(field.id, e.target.value)}
                   disabled={!isEditable || submitMutation.isPending}
                   placeholder={isEditable ? `Document ${field.label.toLowerCase()}...` : 'No comments provided.'}
                 />
               </div>
             ))}

             <div className="bg-slate-50/70 dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 mt-6">
               <label className="block text-xs font-bold text-slate-900 dark:text-white mb-1 uppercase tracking-wider">Final Manager Rating (0.0 - 100.0)</label>
               <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Provide a final adjusted rating based on the system score and your evaluation.</p>
               <input
                 type="number"
                 step="0.1"
                 min="0"
                 max="100"
                 className="w-44 border-slate-200 dark:border-slate-700 rounded-xl shadow-2xs focus:ring-2 focus:ring-blue-500 text-lg font-bold text-blue-600 dark:text-blue-400 p-2.5 border bg-white dark:bg-slate-900 disabled:bg-slate-100 dark:disabled:bg-slate-800"
                 value={formData.manager_rating || ''}
                 onChange={(e) => handleChange('manager_rating', e.target.value)}
                 disabled={!isEditable || submitMutation.isPending}
                 placeholder="e.g. 95.0"
               />
             </div>
           </div>
           
           {/* Actions */}
           {isEditable && (
             <div className="flex justify-end items-center gap-3 mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 print:hidden">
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
                 className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs disabled:opacity-50 transition-all flex items-center gap-1.5 cursor-pointer"
               >
                 <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                 <span>{submitMutation.isPending ? 'Submitting...' : 'Sign & Submit'}</span>
               </button>
             </div>
           )}
           
           {!isEditable && (
             <div className="mt-6 p-3.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs rounded-xl text-center uppercase tracking-wider">
               This evaluation has been signed and submitted.
             </div>
           )}
        </div>
      </div>
    </div>
  );
}
