import React, { useState, useCallback } from 'react';
import { Settings2, Eye, EyeOff, GripVertical, RotateCcw, X } from 'lucide-react';
import { cn } from '../../utils';

// ── Types ─────────────────────────────────────────────────────────────────────
export interface WidgetDefinition {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  defaultVisible?: boolean;
}

// Persist to localStorage under this key
const LS_KEY = 'dashboard_widget_prefs_v1';

function loadPrefs(storageKey: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePrefs(storageKey: string, prefs: Record<string, boolean>) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(prefs));
  } catch {}
}

// ── Hook: useDashboardWidgets ─────────────────────────────────────────────────
export function useDashboardWidgets(
  widgets: WidgetDefinition[],
  storageKey = LS_KEY
) {
  const [prefs, setPrefs] = useState<Record<string, boolean>>(() => {
    const saved = loadPrefs(storageKey);
    const defaults: Record<string, boolean> = {};
    widgets.forEach(w => {
      defaults[w.id] = saved.hasOwnProperty(w.id) ? saved[w.id] : (w.defaultVisible ?? true);
    });
    return defaults;
  });

  const isVisible = useCallback((id: string) => prefs[id] ?? true, [prefs]);

  const toggle = useCallback((id: string) => {
    setPrefs(prev => {
      const next = { ...prev, [id]: !prev[id] };
      savePrefs(storageKey, next);
      return next;
    });
  }, [storageKey]);

  const reset = useCallback(() => {
    const defaults: Record<string, boolean> = {};
    widgets.forEach(w => { defaults[w.id] = w.defaultVisible ?? true; });
    savePrefs(storageKey, defaults);
    setPrefs(defaults);
  }, [widgets, storageKey]);

  return { isVisible, toggle, reset, prefs };
}

// ── Widget Manager Panel ──────────────────────────────────────────────────────
interface DashboardWidgetManagerProps {
  widgets: WidgetDefinition[];
  prefs: Record<string, boolean>;
  onToggle: (id: string) => void;
  onReset: () => void;
}

function DashboardWidgetManagerPanel({
  widgets, prefs, onToggle, onReset, onClose,
}: DashboardWidgetManagerProps & { onClose: () => void }) {
  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px] animate-in fade-in duration-200"
        onClick={onClose}
      />
      <div className="fixed right-4 top-16 z-50 w-72 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2">
            <Settings2 size={15} className="text-blue-500" />
            <span className="text-sm font-bold text-slate-800 dark:text-white">Customize Widgets</span>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 transition-colors">
            <X size={14} />
          </button>
        </div>

        {/* Widget list */}
        <div className="p-3 space-y-1.5 max-h-[60vh] overflow-y-auto">
          {widgets.map(w => {
            const visible = prefs[w.id] ?? true;
            return (
              <button
                key={w.id}
                onClick={() => onToggle(w.id)}
                className={cn(
                  'w-full flex items-center gap-3 p-3 rounded-xl border transition-all duration-150 text-left group',
                  visible
                    ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/60 hover:bg-blue-100/60 dark:hover:bg-blue-950/50'
                    : 'bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-800'
                )}
              >
                <GripVertical size={14} className="text-slate-300 dark:text-slate-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className={cn('text-xs font-semibold truncate', visible ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500')}>
                    {w.label}
                  </div>
                  {w.description && (
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">{w.description}</div>
                  )}
                </div>
                <div className={cn('shrink-0 transition-colors', visible ? 'text-blue-500' : 'text-slate-300 dark:text-slate-600')}>
                  {visible ? <Eye size={15} /> : <EyeOff size={15} />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <button
            onClick={onReset}
            className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors font-medium"
          >
            <RotateCcw size={12} /> Reset to defaults
          </button>
        </div>
      </div>
    </>
  );
}

// ── Trigger Button ────────────────────────────────────────────────────────────
interface DashboardWidgetManagerTriggerProps {
  widgets: WidgetDefinition[];
  prefs: Record<string, boolean>;
  onToggle: (id: string) => void;
  onReset: () => void;
  className?: string;
}

export function DashboardWidgetManager({
  widgets, prefs, onToggle, onReset, className,
}: DashboardWidgetManagerTriggerProps) {
  const [open, setOpen] = useState(false);
  const hiddenCount = widgets.filter(w => !(prefs[w.id] ?? true)).length;

  return (
    <div className={cn('relative', className)}>
      <button
        onClick={() => setOpen(v => !v)}
        className={cn(
          'inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all duration-150',
          open
            ? 'bg-blue-600 text-white border-blue-600 shadow-md'
            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-600 hover:text-blue-600 dark:hover:text-blue-400 hover:shadow-sm'
        )}
        title="Customize dashboard widgets"
      >
        <Settings2 size={13} />
        Widgets
        {hiddenCount > 0 && (
          <span className="ml-0.5 bg-red-500 text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
            {hiddenCount}
          </span>
        )}
      </button>

      {open && (
        <DashboardWidgetManagerPanel
          widgets={widgets}
          prefs={prefs}
          onToggle={onToggle}
          onReset={onReset}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export default DashboardWidgetManager;
