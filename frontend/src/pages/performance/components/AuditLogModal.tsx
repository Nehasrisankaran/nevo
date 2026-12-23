import { useQuery } from '@tanstack/react-query';
import { api } from '../../../services/api';
import { X, Activity, User, ArrowRight } from 'lucide-react';

interface AuditLogModalProps {
  reviewId: number;
  onClose: () => void;
}

export function AuditLogModal({ reviewId, onClose }: AuditLogModalProps) {
  const { data: audits, isLoading } = useQuery({
    queryKey: ['performance-audits', reviewId],
    queryFn: async () => {
      const res = await api.get(`/performance/reviews/${reviewId}/audits`);
      return res.data;
    }
  });

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xl w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/70 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Activity size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold">Review Audit Trail</h2>
              <p className="text-[11px] text-slate-400">Historical state transitions and actions</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 bg-slate-50/50 dark:bg-[#0b0f19]/50">
          {isLoading ? (
            <div className="flex justify-center items-center h-40">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : !audits || audits.length === 0 ? (
            <div className="text-center py-10 text-slate-400 dark:text-slate-500 text-sm">
              No audit logs found for this review.
            </div>
          ) : (
            <div className="space-y-6 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-200 dark:before:via-slate-800 before:to-transparent">
              {audits.map((audit: any) => (
                <div key={audit.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                  <div className="flex items-center justify-center w-10 h-10 rounded-full border border-white dark:border-slate-800 bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                    <User size={16} />
                  </div>

                  <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] bg-white dark:bg-[#131b2e] p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-bold text-slate-900 dark:text-white capitalize text-xs sm:text-sm">
                        {audit.action.replace(/_/g, ' ')}
                      </span>
                      <time className="text-[11px] text-slate-400 font-medium">
                        {new Date(audit.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })}
                      </time>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-slate-500 dark:text-slate-400 text-[11px]">State Change:</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="px-2 py-0.5 bg-slate-200 dark:bg-slate-800 rounded text-slate-700 dark:text-slate-300 capitalize text-[11px]">
                          {audit.previous_state ? audit.previous_state.replace(/_/g, ' ') : 'N/A'}
                        </span>
                        <ArrowRight size={12} className="text-slate-400" />
                        <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/50 rounded capitalize font-medium text-[11px]">
                          {audit.new_state ? audit.new_state.replace(/_/g, ' ') : 'N/A'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 text-[11px] text-slate-400 font-medium">
                      Action performed by User ID: {audit.actor_id}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
