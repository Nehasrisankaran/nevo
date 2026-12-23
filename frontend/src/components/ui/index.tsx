import { cn } from '../../utils';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export * from './SourceBadge';


// ─────────────────────────────────────────────────────────────
// PageShell — Standard page content wrapper
// Provides: consistent padding that fills the full available width
// ─────────────────────────────────────────────────────────────
interface PageShellProps {
  children: React.ReactNode;
  className?: string;
  /** Pass true for full-height flex pages (e.g. KanbanBoard) */
  fullHeight?: boolean;
}

export function PageShell({ children, className, fullHeight }: PageShellProps) {
  return (
    <div
      className={cn(
        'w-full px-8',
        fullHeight ? 'flex flex-col h-full' : 'py-8',
        className
      )}
    >
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// PageHeader — Standardized page title bar
// Provides: back button, title, optional subtitle, optional action
// ─────────────────────────────────────────────────────────────
interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: string;
  action?: React.ReactNode;
  /** Show/hide the back button. Default: false */
  showBack?: boolean;
  /** Override back navigation */
  onBack?: () => void;
  className?: string;
  children?: React.ReactNode;
}

export function PageHeader({ title, subtitle, action, showBack = false, onBack, className, children }: PageHeaderProps) {
  const navigate = useNavigate();
  const handleBack = onBack ?? (() => navigate(-1));

  return (
    <div className={cn('flex items-start justify-between gap-4 mb-8', className)}>
      <div className="flex items-start gap-4">
        {showBack && (
          <button
            onClick={handleBack}
            title="Go Back"
            className="group mt-0.5 flex items-center justify-center w-8 h-8 rounded-full border border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:border-slate-300 shadow-sm hover:shadow transition-all flex-shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
          {subtitle && (
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>
      <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
        {children}
        {action}
      </div>
    </div>
  );
}


export function Card({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "bg-white dark:bg-[#131b2e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs transition-all",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70", className)}
      {...props}
    />
  );
}

interface BadgeProps {
  children: React.ReactNode;
  className?: string;
}

export function Badge({ children, className }: BadgeProps) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold tracking-wide ring-1 ring-inset ring-current/15', className)}>
      {children}
    </span>
  );
}

interface AvatarProps {
  name: string | null | undefined;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeMap = { xs: 'w-5 h-5 text-[10px]', sm: 'w-7 h-7 text-xs', md: 'w-8 h-8 text-sm', lg: 'w-10 h-10 text-base' };

export function Avatar({ name, src, size = 'sm', className }: AvatarProps) {
  const initials = name
    ? name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : '?';

  if (src) {
    return <img src={src} alt={name || ''} className={cn('rounded-xl object-cover ring-1 ring-black/5 dark:ring-white/10 shadow-2xs', sizeMap[size], className)} />;
  }

  const colors = [
    'bg-blue-50 text-blue-700 ring-blue-700/20 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-400/20',
    'bg-indigo-50 text-indigo-700 ring-indigo-700/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-400/20',
    'bg-emerald-50 text-emerald-700 ring-emerald-700/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-400/20',
    'bg-amber-50 text-amber-700 ring-amber-700/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-400/20',
    'bg-rose-50 text-rose-700 ring-rose-700/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-400/20',
    'bg-violet-50 text-violet-700 ring-violet-700/20 dark:bg-violet-950/60 dark:text-violet-300 dark:ring-violet-400/20'
  ];
  const color = colors[(name?.charCodeAt(0) || 0) % colors.length];

  return (
    <div className={cn('rounded-xl flex items-center justify-center font-bold flex-shrink-0 ring-1 shadow-2xs transition-transform', sizeMap[size], color, className)}>
      {initials}
    </div>
  );
}

interface ProgressBarProps {
  value: number;
  className?: string;
  color?: string;
}

export function ProgressBar({ value, className, color = 'bg-blue-600' }: ProgressBarProps) {
  return (
    <div className={cn('w-full bg-slate-100 rounded-full h-1.5 overflow-hidden', className)}>
      <div
        className={cn('h-1.5 rounded-full transition-all duration-300', color)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

interface SpinnerProps {
  className?: string;
}

export function Spinner({ className }: SpinnerProps) {
  return (
    <div className={cn('animate-spin rounded-full border-2 border-slate-200 border-t-blue-600 w-5 h-5', className)} />
  );
}

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200/50 dark:from-slate-800 dark:to-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 flex items-center justify-center text-slate-500 dark:text-slate-400 mb-4 shadow-2xs">
        {icon}
      </div>
      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1 tracking-tight">{title}</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mb-5 leading-relaxed">{description}</p>
      {action}
    </div>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  children: React.ReactNode;
}

const variantMap = {
  primary: 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs hover:shadow active:scale-[0.98] active:translate-y-[0.5px] focus-visible:ring-blue-500',
  secondary: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 hover:border-slate-300 shadow-2xs hover:shadow-xs active:scale-[0.98] active:translate-y-[0.5px] focus-visible:ring-slate-400',
  ghost: 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 active:scale-[0.98] active:translate-y-[0.5px] focus-visible:ring-slate-400',
  danger: 'bg-red-600 hover:bg-red-700 text-white shadow-xs hover:shadow active:scale-[0.98] active:translate-y-[0.5px] focus-visible:ring-red-500',
};

const sizeMapBtn = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm', lg: 'px-5 py-2.5 text-sm' };

export function Button({ variant = 'secondary', size = 'md', loading, children, className, disabled, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none',
        variantMap[variant],
        sizeMapBtn[size],
        className
      )}
    >
      {loading && <Spinner className="w-3.5 h-3.5" />}
      {children}
    </button>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className, id, ...props }: InputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={id} className="text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</label>}
      <input
        id={id}
        {...props}
        className={cn(
          'w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0e1626] border rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 transition-all duration-150 shadow-2xs',
          'focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500',
          error ? 'border-red-400' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700',
          className
        )}
      />
      {error && <p className="text-xs font-medium text-red-500">{error}</p>}
    </div>
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  children: React.ReactNode;
}

export function Select({ label, error, className, id, children, ...props }: SelectProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={id} className="text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</label>}
      <select
        id={id}
        {...props}
        className={cn(
          'w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0e1626] border rounded-xl text-slate-900 dark:text-slate-100 transition-all duration-150 shadow-2xs appearance-none',
          'focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500',
          error ? 'border-red-400' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700',
          className
        )}
      >
        {children}
      </select>
      {error && <p className="text-xs font-medium text-red-500">{error}</p>}
    </div>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ label, error, className, id, ...props }: TextareaProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={id} className="text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</label>}
      <textarea
        id={id}
        {...props}
        className={cn(
          'w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0e1626] border rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 transition-all duration-150 resize-none shadow-2xs',
          'focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500',
          error ? 'border-red-400' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700',
          className
        )}
      />
      {error && <p className="text-xs font-medium text-red-500">{error}</p>}
    </div>
  );
}

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const modalSizeMap = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

export function Modal({ open, onClose, title, children, size = 'md', overflowVisible = false }: ModalProps & { overflowVisible?: boolean }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-150"
      onKeyDown={e => e.key === 'Escape' && onClose()}
      tabIndex={-1}
    >
      {/* Click outside to close backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} title="Click outside to close" />

      {/* Modal Dialog container */}
      <div className={cn('relative w-full bg-white rounded-2xl shadow-2xl flex flex-col max-h-[90vh] z-10', modalSizeMap[size], overflowVisible ? 'overflow-visible' : 'overflow-hidden')}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 px-2.5 py-1 rounded-lg transition-colors shadow-xs"
              title="Close modal"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              <span>Back</span>
            </button>
            <h2 className="text-base font-semibold text-slate-800">{title}</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors p-1.5 rounded-lg hover:bg-slate-100" title="Close">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className={cn("flex-1 rounded-b-2xl", overflowVisible ? "overflow-visible" : "overflow-y-auto")}>{children}</div>
      </div>
    </div>
  );
}
