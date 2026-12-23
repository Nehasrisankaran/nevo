import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { toast } from '../../stores/notificationStore';
import { TrendingDown, Activity, User, CheckCircle, Brain } from 'lucide-react';

export default function ManagerProactiveDashboardPage() {
  const [signals, setSignals] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    fetchSignals();
  }, []);

  const fetchSignals = async () => {
    try {
      const res = await api.get('/performance/signals/manager');
      setSignals(res.data);
    } catch (err) {
      console.error('Failed to fetch manager signals', err);
    } finally {
      setIsLoading(false);
    }
  };

  const resolveSignal = async (signalId: number) => {
    try {
      await api.put(`/performance/signals/${signalId}/resolve`);
      setSignals(signals.filter(s => s.id !== signalId));
      toast.success('Signal resolved successfully');
    } catch (err: any) {
      toast.error('Failed to resolve signal: ' + (err.response?.data?.detail || err.message));
    }
  };

  if (isLoading) {
    return <div className="p-6">Loading proactive signals...</div>;
  }

  const highRisk = signals.filter(s => s.severity === 'high').length;
  const medRisk = signals.filter(s => s.severity === 'medium').length;
  const lowRisk = signals.filter(s => s.severity === 'low').length;

  const handleScanTeam = async () => {
    setIsScanning(true);
    try {
      const res = await api.post('/performance/signals/analyze-team');
      setSignals(res.data);
      toast.success(`Team scan complete. Analyzed ${res.data?.length || 0} signals.`, 'AI Scan Finished');
    } catch (err: any) {
      toast.error('Failed to scan team: ' + (err.response?.data?.detail || err.message));
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">
            Proactive Signals
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time performance attention signals and early risk detection for direct reports.
          </p>
        </div>
        <button
          onClick={handleScanTeam}
          disabled={isScanning}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold text-xs rounded-xl transition-all shadow-sm hover:shadow cursor-pointer active:scale-95"
        >
          <Brain size={16} className={isScanning ? 'animate-pulse' : ''} />
          <span>{isScanning ? 'Scanning Team...' : 'Run AI Scan Now'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Col: Signals List */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Active Attention Signals ({signals.length})</h2>

          {signals.length === 0 ? (
            <div className="bg-white dark:bg-[#131b2e] p-10 rounded-2xl border border-slate-200/90 dark:border-slate-800 text-center shadow-xs">
              <CheckCircle className="mx-auto h-12 w-12 text-emerald-500 mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">All Clear</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                No active performance risks detected for any of your direct reports.
              </p>
            </div>
          ) : (
            signals.map((signal) => (
              <div key={signal.id} className="bg-white dark:bg-[#131b2e] p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex gap-4">
                <div className={`mt-0.5 p-3 rounded-xl shrink-0 ${signal.severity === 'high' ? 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50' :
                    signal.severity === 'medium' ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50' :
                      'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50'
                  }`}>
                  {signal.signal_type.includes('AI Insight') ? <Brain size={20} /> : <TrendingDown size={20} />}
                </div>
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${signal.severity === 'high' ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300' :
                            signal.severity === 'medium' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300' :
                              'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300'
                          }`}>
                          {signal.severity} Priority
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {signal.detected_at ? new Date(signal.detected_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                        </span>
                      </div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-base">{signal.signal_type}</h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{signal.supporting_evidence}</p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                      <div className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px]">
                        <User size={11} />
                      </div>
                      Employee ID: {signal.employee_id}
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => resolveSignal(signal.id)}
                        className="text-xs font-semibold px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        Dismiss
                      </button>
                      <button className="text-xs font-semibold px-3 py-1.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/60 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors cursor-pointer">
                        Schedule Check-in
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Right Col: Info/Stats */}
        <div className="space-y-6">
          {/* Team Health Analytics */}
          <div className="bg-white dark:bg-[#131b2e] p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
            <h3 className="font-bold text-base text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Activity size={18} className="text-blue-600 dark:text-blue-400" /> Team Health Metrics
            </h3>

            <div className="space-y-3">
              <div className="flex justify-between items-center p-3 bg-red-50 dark:bg-red-950/40 rounded-xl border border-red-100 dark:border-red-900/50">
                <span className="text-xs font-semibold text-red-700 dark:text-red-300">High Risk Signals</span>
                <span className="text-base font-bold text-red-700 dark:text-red-300">{highRisk}</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-100 dark:border-amber-900/50">
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">Medium Risk Signals</span>
                <span className="text-base font-bold text-amber-700 dark:text-amber-300">{medRisk}</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-100 dark:border-blue-900/50">
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">Low Risk Signals</span>
                <span className="text-base font-bold text-blue-700 dark:text-blue-300">{lowRisk}</span>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-white dark:bg-[#131b2e] p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
            <h3 className="font-bold text-base text-slate-900 dark:text-white mb-4">Quick Actions</h3>
            <div className="space-y-3">
              <button
                onClick={handleScanTeam}
                disabled={isScanning}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold text-xs rounded-xl transition-all shadow-sm cursor-pointer active:scale-95"
              >
                {isScanning ? (
                  <>
                    <Brain size={16} className="animate-pulse" /> Scanning Team...
                  </>
                ) : (
                  <>
                    <Brain size={16} /> Run AI Scan Now
                  </>
                )}
              </button>
              <button
                onClick={() => navigate('/performance/goals')}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl transition-all shadow-2xs cursor-pointer active:scale-95"
              >
                View All Team Goals
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
