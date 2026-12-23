import { useState, useEffect } from 'react';
import { cn } from '../../utils';

interface AttendanceClockCardProps {
  className?: string;
  onClick?: () => void;
}

export function AttendanceClockCard({ className, onClick }: AttendanceClockCardProps) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const day = now.getDate();
  const monthName = now.toLocaleString('default', { month: 'short' });
  const year = now.getFullYear();
  const dayOfWeek = now.toLocaleString('default', { weekday: 'short' });

  // Separate hours, minutes, seconds and AM/PM to prevent line breaks
  const hoursRaw = now.getHours();
  const ampm = hoursRaw >= 12 ? 'PM' : 'AM';
  const hours = String(hoursRaw % 12 || 12).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');

  return (
    <div
      onClick={onClick}
      className={cn(
        "bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between min-h-[185px] transition-all hover:shadow-sm overflow-hidden",
        onClick && "cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md active:scale-[0.99]",
        className
      )}
    >
      {/* Top Header: Title & Live indicator */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
          Attendance
        </h3>
        <div className="flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-emerald-200/60 dark:border-emerald-800/50 shrink-0 select-none">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>Live</span>
        </div>
      </div>

      {/* Center: Live Digital Clock - guaranteed single line */}
      <div className="my-auto py-1">
        <div className="flex items-baseline gap-1 font-mono whitespace-nowrap leading-none">
          <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums tracking-tight">
            {hours}:{minutes}
          </span>
          <span className="text-xs sm:text-sm font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
            :{seconds}
          </span>
          <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase ml-1">
            {ampm}
          </span>
        </div>
        <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-1.5 truncate">
          {dayOfWeek}, {day} {monthName} {year}
        </p>
      </div>

      {/* Bottom: Shift Details */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px] shrink-0">
        <span className="text-slate-500 dark:text-slate-400 truncate">General Shift</span>
        <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0 tabular-nums whitespace-nowrap">
          10:30 AM – 7:30 PM
        </span>
      </div>
    </div>
  );
}
