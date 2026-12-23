import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { holidayApi } from '../../services/api';
import { FIXED_HOLIDAYS_2026, type Holiday } from '../../data/holidays';
import { cn } from '../../utils';

interface UpcomingHolidaysWidgetProps {
  variant?: 'default' | 'admin';
  color?: 'blue' | 'pink';
  monthOnly?: boolean;
  daysAhead?: number;
  compact?: boolean;
  className?: string;
}

function parseHolidayDate(dateStr: string): Date {
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day);
  }
  return new Date(dateStr);
}

function getDaysUntil(date: Date): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  return `In ${diffDays} days`;
}

export function UpcomingHolidaysWidget({
  variant = 'default',
  color = 'blue',
  monthOnly = false,
  daysAhead = 30,
  compact = false,
  className
}: UpcomingHolidaysWidgetProps) {
  const { orgId } = useAuthStore();
  const currentYear = new Date().getFullYear() || 2026;

  // Color theme mapping
  const isBlue = color === 'blue';
  const iconColor = isBlue ? 'text-blue-600' : 'text-pink-600';
  const badgeClasses = isBlue
    ? 'bg-blue-50 text-blue-700 border-blue-100'
    : 'bg-pink-50 text-pink-700 border-pink-100';

  // Query organization holidays if available
  const { data: apiHolidays } = useQuery({
    queryKey: ['holidays', orgId, currentYear],
    queryFn: async () => {
      if (!orgId) return [];
      try {
        const res = await holidayApi.list(orgId, { year: currentYear });
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    staleTime: 1000 * 60 * 15,
  });

  // Combine and deduplicate fixed holidays and API holidays
  const allHolidays: Holiday[] = useMemo(() => {
    const map = new Map<string, Holiday>();

    // Seed with fixed 2026 holidays
    FIXED_HOLIDAYS_2026.forEach(h => {
      map.set(`${h.date}-${h.name}`, h);
    });

    // Merge any custom API holidays
    if (Array.isArray(apiHolidays) && apiHolidays.length > 0) {
      apiHolidays.forEach((h: any) => {
        const d = parseHolidayDate(h.date);
        const day = !isNaN(d.getTime())
          ? d.toLocaleDateString('en-US', { weekday: 'long' })
          : '';

        map.set(`${h.date}-${h.name}`, {
          id: h.id || `${h.date}-${h.name}`,
          name: h.name,
          date: h.date,
          day,
        });
      });
    }

    // Sort chronologically
    return Array.from(map.values()).sort((a, b) => {
      const timeA = parseHolidayDate(a.date).getTime();
      const timeB = parseHolidayDate(b.date).getTime();
      return timeA - timeB;
    });
  }, [apiHolidays]);

  // Filter upcoming holidays within next 30 days (or daysAhead)
  const displayHolidays = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const maxDate = new Date(today);
    maxDate.setDate(today.getDate() + daysAhead);
    maxDate.setHours(23, 59, 59, 999);

    return allHolidays.filter(h => {
      const d = parseHolidayDate(h.date);
      d.setHours(0, 0, 0, 0);
      return !isNaN(d.getTime()) && d >= today && d <= maxDate;
    });
  }, [allHolidays, daysAhead]);

  const widgetTitle = daysAhead === 30
    ? 'Upcoming Holidays'
    : `Upcoming Holidays (${daysAhead} Days)`;

  if (variant === 'admin') {
    return (
      <div
        className={cn(
          "bg-white rounded-2xl border border-slate-100 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] overflow-hidden flex flex-col",
          className
        )}
      >
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Calendar className={iconColor} size={20} />
              Upcoming Holidays <span className="text-slate-400 font-normal text-sm">(Next 30 Days)</span>
            </h2>
            <p className="text-sm text-slate-500 mt-1">Scheduled company holidays & observances in the next 30 days.</p>
          </div>
          <span className={cn("text-xs font-semibold px-2.5 py-1 rounded-full border", badgeClasses)}>
            {displayHolidays.length} {displayHolidays.length === 1 ? 'Day' : 'Days'}
          </span>
        </div>

        <div className="p-0 flex-1 overflow-hidden flex flex-col">
          <ul className="divide-y divide-slate-100 max-h-[350px] overflow-y-auto custom-scrollbar flex-1">
            {displayHolidays.map(holiday => {
              const holidayDate = parseHolidayDate(holiday.date);
              const daysUntil = getDaysUntil(holidayDate);

              return (
                <li
                  key={holiday.id}
                  className="p-4 hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className={cn("flex-shrink-0 w-10 h-10 rounded-xl flex flex-col items-center justify-center border", badgeClasses)}>
                      <span className="text-[10px] font-bold uppercase leading-none">
                        {holidayDate.toLocaleString('default', { month: 'short' })}
                      </span>
                      <span className="text-sm font-bold leading-none mt-0.5">
                        {holidayDate.getDate()}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800">{holiday.name}</p>
                      <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <span>{holiday.day}</span>
                        <span className="text-slate-300">•</span>
                        <span className="text-blue-600 font-semibold">{daysUntil}</span>
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
            {displayHolidays.length === 0 && (
              <li className="p-8 text-center text-slate-400 text-sm">
                No upcoming holidays in the next 30 days.
              </li>
            )}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl shadow-xs flex flex-col transition-all overflow-hidden",
        compact ? "min-h-[185px] p-4 justify-between" : "h-full min-h-[340px] p-5",
        className
      )}
    >
      <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800/80 shrink-0 gap-2">
        <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm">
          <Calendar size={15} className="text-blue-600 dark:text-blue-400" />
          {widgetTitle}
        </h3>
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 shrink-0">
          {displayHolidays.length} {displayHolidays.length === 1 ? 'Day' : 'Days'}
        </span>
      </div>

      <div className="p-0 flex-1 overflow-hidden flex flex-col pt-2">
        <ul className={cn(
          "divide-y divide-slate-100 dark:divide-slate-800/80 overflow-y-auto custom-scrollbar flex-1",
          compact ? "max-h-[125px]" : "max-h-[320px]"
        )}>
          {displayHolidays.map((holiday, idx) => {
            const holidayDate = parseHolidayDate(holiday.date);
            const daysUntil = getDaysUntil(holidayDate);

            // Rotating vibrant solid badge colors matching reference image 4
            const badgeColors = [
              'bg-amber-500 text-white',
              'bg-emerald-600 text-white',
              'bg-blue-600 text-white',
              'bg-purple-600 text-white',
            ];
            const badgeColorClass = badgeColors[idx % badgeColors.length];

            return (
              <li
                key={holiday.id}
                className={cn(
                  "hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-2.5 rounded-xl",
                  compact ? "px-1.5 py-1.5" : "p-3 gap-3"
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={cn(
                    "flex-shrink-0 rounded-xl flex flex-col items-center justify-center font-bold shadow-2xs",
                    compact ? "w-8 h-8" : "w-10 h-10",
                    badgeColorClass
                  )}>
                    <span className={cn(
                      "font-bold uppercase leading-none",
                      compact ? "text-[8px]" : "text-[9px]"
                    )}>
                      {holidayDate.toLocaleString('default', { month: 'short' })}
                    </span>
                    <span className={cn(
                      "font-bold leading-none mt-0.5",
                      compact ? "text-xs" : "text-sm"
                    )}>
                      {holidayDate.getDate()}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className={cn(
                      "font-semibold text-slate-800 dark:text-slate-200 truncate",
                      compact ? "text-xs" : "text-sm"
                    )}>
                      {holiday.name}
                    </p>
                    <p className={cn(
                      "font-medium text-slate-400 flex items-center gap-1.5",
                      compact ? "text-[10px]" : "text-xs"
                    )}>
                      <span>{holiday.day}</span>
                      <span>•</span>
                      <span className="text-blue-600 dark:text-blue-400 font-semibold">{daysUntil}</span>
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
          {displayHolidays.length === 0 && (
            <li className={cn(
              "text-center text-slate-400 text-xs",
              compact ? "p-4" : "p-8"
            )}>
              No upcoming holidays in the next 30 days.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
