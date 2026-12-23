import { useEffect } from 'react';
import { useNotificationStore, type ToastNotification, type NotificationType } from '../../stores/notificationStore';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X, HelpCircle } from 'lucide-react';

const TOAST_ICONS: Record<NotificationType, React.ReactNode> = {
  success: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />,
  error: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />,
  warning: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
  info: <Info className="w-5 h-5 text-blue-500 shrink-0" />,
};

const TOAST_BORDER_ACCENT: Record<NotificationType, string> = {
  success: 'border-l-4 border-l-emerald-500',
  error: 'border-l-4 border-l-rose-500',
  warning: 'border-l-4 border-l-amber-500',
  info: 'border-l-4 border-l-blue-500',
};

const TOAST_BG_BADGE: Record<NotificationType, string> = {
  success: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  error: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60',
  warning: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  info: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60',
};

function ToastItem({ toast, onRemove }: { toast: ToastNotification; onRemove: () => void }) {
  return (
    <div
      role="alert"
      className={`relative flex items-start gap-3.5 p-4 bg-white/95 dark:bg-[#131b2e]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-[0_10px_30px_-5px_rgba(0,0,0,0.15)] dark:shadow-[0_10px_30px_-5px_rgba(0,0,0,0.4)] ${TOAST_BORDER_ACCENT[toast.type]} transition-all duration-300 animate-in fade-in slide-in-from-top-3`}
    >
      <div className="mt-0.5">
        {TOAST_ICONS[toast.type]}
      </div>

      <div className="flex-1 pr-2 min-w-0">
        {toast.title && (
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white mb-0.5">
            {toast.title}
          </h4>
        )}
        <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed break-words">
          {toast.message}
        </p>
      </div>

      <button
        onClick={onRemove}
        aria-label="Close notification"
        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
      >
        <X size={15} />
      </button>
    </div>
  );
}

export function AppNotifications() {
  const { toasts, confirmDialog, removeToast, closeConfirm } = useNotificationStore();

  // Handle ESC key for confirmation modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && confirmDialog) {
        closeConfirm(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmDialog, closeConfirm]);

  return (
    <>
      {/* Toast notifications container in top-right */}
      <div
        aria-live="polite"
        className="fixed top-5 right-5 z-[9999] flex flex-col gap-2.5 w-88 max-w-[calc(100vw-2.5rem)] pointer-events-none"
      >
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto">
            <ToastItem toast={t} onRemove={() => removeToast(t.id)} />
          </div>
        ))}
      </div>

      {/* In-app confirmation dialog modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs animate-in fade-in duration-200">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl transition-all animate-in zoom-in-95 duration-200 text-slate-900 dark:text-white"
          >
            <div className="flex items-start gap-4 mb-4">
              <div
                className={`p-3 rounded-2xl shrink-0 border ${
                  confirmDialog.options.type === 'danger'
                    ? TOAST_BG_BADGE.error
                    : confirmDialog.options.type === 'info'
                    ? TOAST_BG_BADGE.info
                    : TOAST_BG_BADGE.warning
                }`}
              >
                {confirmDialog.options.type === 'danger' ? (
                  <AlertCircle size={22} className="text-rose-600 dark:text-rose-400" />
                ) : confirmDialog.options.type === 'info' ? (
                  <HelpCircle size={22} className="text-blue-600 dark:text-blue-400" />
                ) : (
                  <AlertTriangle size={22} className="text-amber-600 dark:text-amber-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                  {confirmDialog.options.title || 'Confirm Action'}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {confirmDialog.options.message}
                </p>
              </div>
            </div>

            <div className="flex justify-end items-center gap-3 mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => closeConfirm(false)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                {confirmDialog.options.cancelText || 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => closeConfirm(true)}
                className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white shadow-sm transition-all cursor-pointer ${
                  confirmDialog.options.type === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {confirmDialog.options.confirmText || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
