import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Calendar, Plus, Play } from 'lucide-react';
import { toast, confirmDialog } from '../../stores/notificationStore';

export default function ReviewCyclesPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    period_start: '',
    period_end: ''
  });

  const { data: cycles, isLoading: loadingCycles } = useQuery({
    queryKey: ['review-cycles'],
    queryFn: async () => {
      const { data } = await api.get('/performance/review-cycles');
      return data;
    }
  });

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const { data } = await api.post('/performance/review-cycles', payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['review-cycles'] });
      setShowCreate(false);
      setFormData({ name: '', period_start: '', period_end: '' });
      toast.success('Review cycle created successfully');
    },
    onError: (err: any) => {
      toast.error('Error creating cycle: ' + (err.response?.data?.detail || err.message));
    }
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(formData);
  };

  return (
    <div className="space-y-6 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">
            Review Cycles
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage periodic performance evaluation cycles across departments.
          </p>
        </div>
        <button 
          onClick={() => setShowCreate(!showCreate)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all font-semibold text-xs shadow-sm hover:shadow cursor-pointer active:scale-95"
        >
          <Plus size={16} />
          <span>{showCreate ? 'Close Form' : 'Create Cycle'}</span>
        </button>
      </div>

      {showCreate && (
        <div className="bg-white dark:bg-[#131b2e] p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs">
          <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">New Review Cycle</h2>
          <form onSubmit={handleCreate} className="space-y-4 max-w-2xl">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Cycle Title</label>
              <input 
                type="text" 
                required
                placeholder="e.g. Q3 2026 Performance Review"
                className="w-full border-slate-200 dark:border-slate-700 rounded-xl p-2.5 border focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Period Start</label>
                <input 
                  type="date" 
                  required
                  className="w-full border-slate-200 dark:border-slate-700 rounded-xl p-2.5 border focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
                  value={formData.period_start}
                  onChange={e => setFormData({ ...formData, period_start: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Period End</label>
                <input 
                  type="date" 
                  required
                  className="w-full border-slate-200 dark:border-slate-700 rounded-xl p-2.5 border focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm"
                  value={formData.period_end}
                  onChange={e => setFormData({ ...formData, period_end: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button 
                type="button" 
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                disabled={createMutation.isPending}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-xl transition-colors disabled:opacity-50 shadow-xs cursor-pointer active:scale-95"
              >
                {createMutation.isPending ? 'Creating...' : 'Save Cycle'}
              </button>
            </div>
          </form>
        </div>
      )}

      {loadingCycles ? (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400 bg-white dark:bg-[#131b2e] rounded-2xl border border-slate-200/80 dark:border-slate-800">
          Loading cycles...
        </div>
      ) : cycles?.length === 0 ? (
        <div className="py-16 px-6 text-center bg-white dark:bg-[#131b2e] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs flex flex-col items-center justify-center">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/50 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-4 shadow-2xs">
            <Calendar size={28} />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">No Review Cycles Found</h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mt-1 mb-6 leading-relaxed">
            There are currently no performance review cycles configured. Create a cycle to evaluate team performance.
          </p>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs transition-all shadow-sm hover:shadow cursor-pointer active:scale-95"
          >
            <Plus size={15} />
            <span>Create Your First Cycle</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {cycles?.map((cycle: any) => (
            <CycleCard key={cycle.id} cycle={cycle} />
          ))}
        </div>
      )}
    </div>
  );
}

function CycleCard({ cycle }: { cycle: any }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [employeeId, setEmployeeId] = useState('');

  // Fetch employees to select from
  const { data: employees } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => {
      const { data } = await api.get('/employees');
      return data;
    }
  });

  const { data: reports } = useQuery({
    queryKey: ['cycle-reports', cycle.id],
    queryFn: async () => {
      const { data } = await api.get(`/performance/review-cycles/${cycle.id}/reports`);
      return data;
    }
  });

  const startReviewMutation = useMutation({
    mutationFn: async (empId: string) => {
      const { data } = await api.post(`/performance/review-cycles/${cycle.id}/employees/${empId}/start`);
      return data;
    },
    onSuccess: (data) => {
      toast.success('Review started successfully');
      setEmployeeId('');
      queryClient.invalidateQueries({ queryKey: ['cycle-reports', cycle.id] });
      if (data && data.report_id) {
        navigate(`/performance/reviews/${data.report_id}/manager-review`);
      }
    },
    onError: (err: any) => {
      toast.error('Error starting review: ' + (err.response?.data?.detail || err.message));
    }
  });

  return (
    <div className="bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
      <div className="bg-slate-50/80 dark:bg-slate-900/60 p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800 flex justify-between items-center">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{cycle.name}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
            <Calendar size={13} className="text-blue-600 dark:text-blue-400" /> {cycle.period_start} to {cycle.period_end}
          </p>
        </div>
        <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 rounded-full text-[11px] font-semibold uppercase tracking-wider">
          {cycle.status}
        </span>
      </div>
      <div className="p-4 sm:p-5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Start Employee Review</h4>
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <select 
            className="flex-1 border-slate-200 dark:border-slate-700 rounded-xl p-2.5 border text-xs sm:text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
            value={employeeId}
            onChange={e => setEmployeeId(e.target.value)}
          >
            <option value="">-- Select Employee --</option>
            {employees?.map((emp: any) => (
              <option key={emp.id} value={emp.id}>{emp.first_name} {emp.last_name} ({emp.email})</option>
            ))}
          </select>
          <button
            onClick={async () => {
              if (!employeeId) {
                toast.warning('Select an employee first');
                return;
              }
              const confirmed = await confirmDialog({
                title: 'Start Employee Review?',
                message: 'Are you sure you want to start a review for this employee?',
                confirmText: 'Start Review',
                type: 'info'
              });
              if (confirmed) {
                startReviewMutation.mutate(employeeId);
              }
            }}
            disabled={!employeeId || startReviewMutation.isPending}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 shadow-xs cursor-pointer"
          >
            <Play size={15} />
            <span>{startReviewMutation.isPending ? 'Starting...' : 'Start Review'}</span>
          </button>
        </div>
      </div>
      
      {reports && reports.length > 0 && (
        <div className="border-t border-slate-200/80 dark:border-slate-800">
          <div className="bg-slate-50/60 dark:bg-slate-900/40 px-4 sm:px-5 py-2.5 text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            Active Reviews ({reports.length})
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-64 overflow-y-auto custom-scrollbar">
            {reports.map((report: any) => (
              <li key={report.id} className="p-4 flex items-center justify-between hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">{report.employee_name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{report.employee_email}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${
                    report.status === 'manager_review_pending' ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60' :
                    report.status === 'finalized' ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60' :
                    'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}>
                    {report.status.replace(/_/g, ' ')}
                  </span>
                  <button
                    onClick={() => navigate(`/performance/reviews/${report.id}/manager-review`)}
                    className="text-xs sm:text-sm text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold cursor-pointer"
                  >
                    Open Review
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
