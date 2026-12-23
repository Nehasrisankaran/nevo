import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import TeamsReAuthPanel from './components/TeamsReAuthPanel';
import { KeyRound, ShieldCheck, Lock } from 'lucide-react';

export default function TeamsTokenPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const role = (user?.role || '').toLowerCase();
  const isManager = role === 'manager' || role === 'admin' || role === 'project_manager' || role === 'hr';

  // Redirect non-managers away immediately
  useEffect(() => {
    if (!isManager) {
      navigate('/project-manager/all-tasks', { replace: true });
    }
  }, [isManager, navigate]);

  if (!isManager) return null;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Teams Token Manager
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-800/60 rounded-full flex items-center gap-1">
              <Lock size={11} />
              Manager Only
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage Microsoft Graph API authentication token for the Fanam PM Teams reminder bot
          </p>
        </div>

        {/* Status Pill */}
        <div className="self-start md:self-auto flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm text-sm text-slate-600 dark:text-slate-300">
          <ShieldCheck size={15} className="text-emerald-500" />
          <span className="font-medium">
            Logged in as <span className="font-bold text-slate-800 dark:text-white">{user?.full_name || user?.email}</span>
          </span>
        </div>
      </div>

      {/* Info Banner */}
      <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 rounded-xl p-4 flex items-start gap-3">
        <KeyRound size={18} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-800 dark:text-blue-300 space-y-1">
          <div className="font-bold text-sm">When to use this page</div>
          <ul className="list-disc list-inside space-y-0.5 text-blue-700 dark:text-blue-400">
            <li>Teams bot stopped sending reminders or returns auth errors</li>
            <li>Activity Log shows <span className="font-mono font-semibold">AUTH RE-LOGIN REQUIRED</span></li>
            <li>Token cache is near expiry (90-day Microsoft limit)</li>
            <li>You need to re-login the bot without terminal/VM access</li>
          </ul>
        </div>
      </div>

      {/* Re-Auth Panel */}
      <TeamsReAuthPanel
        onReAuthComplete={() => {
          // Optionally navigate to activity log after success
        }}
      />
    </div>
  );
}
