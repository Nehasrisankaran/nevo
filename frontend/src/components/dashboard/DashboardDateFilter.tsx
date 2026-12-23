import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, RefreshCw, X, Check } from 'lucide-react';

export type TimeframeOption = 'today' | 'week' | 'month' | 'year' | 'custom';

export interface DateRangeInfo {
  start?: string | null;
  end?: string | null;
  label?: string;
  timeframe?: string;
}

interface DashboardDateFilterProps {
  timeframe: TimeframeOption;
  customDate?: string | null;
  dateRange?: DateRangeInfo;
  isRefreshing?: boolean;
  onTimeframeChange: (tf: TimeframeOption, customDate?: string | null) => void;
  onRefresh: () => void;
  className?: string;
  variant?: 'hero' | 'bar'; // 'hero' for dark/gradient banners, 'bar' for page shells
}

export function DashboardDateFilter({
  timeframe,
  customDate,
  dateRange,
  isRefreshing = false,
  onTimeframeChange,
  onRefresh,
  className = '',
  variant = 'hero',
}: DashboardDateFilterProps) {
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);

  // Calendar month navigation state
  const today = useMemo(() => new Date(), []);
  const [viewMonth, setViewMonth] = useState(() => new Date());

  // Close calendar popover on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setIsCalendarOpen(false);
      }
    }
    if (isCalendarOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isCalendarOpen]);

  // Compute exact readable label if not provided by backend
  const displayLabel = useMemo(() => {
    if (dateRange?.label) return dateRange.label;
    if (timeframe === 'custom' && customDate) {
      const d = new Date(customDate);
      return !isNaN(d.getTime()) ? d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : customDate;
    }
    const now = new Date();
    if (timeframe === 'today') {
      return now.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    }
    if (timeframe === 'week') return 'Current Week';
    if (timeframe === 'month') return now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    if (timeframe === 'year') return String(now.getFullYear());
    return 'Active Period';
  }, [timeframe, customDate, dateRange]);

  // Calendar matrix calculation
  const calendarGrid = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    // Days in month
    const totalDays = lastDay.getDate();

    // Day of week offset (Monday = 0)
    let startOffset = firstDay.getDay() - 1;
    if (startOffset < 0) startOffset = 6;

    const days: { day: number; dateStr: string; isCurrentMonth: boolean; isToday: boolean; isSelected: boolean }[] = [];

    // Preceding empty/prev month slots
    for (let i = 0; i < startOffset; i++) {
      days.push({ day: 0, dateStr: '', isCurrentMonth: false, isToday: false, isSelected: false });
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const currentDay = now.getDate();

    // Days of current view month
    for (let d = 1; d <= totalDays; d++) {
      const monthStr = String(month + 1).padStart(2, '0');
      const dayStr = String(d).padStart(2, '0');
      const dateStr = `${year}-${monthStr}-${dayStr}`;

      const isToday = year === currentYear && month === currentMonth && d === currentDay;
      const isSelected = timeframe === 'custom' ? customDate === dateStr : (isToday && timeframe === 'today');

      days.push({
        day: d,
        dateStr,
        isCurrentMonth: true,
        isToday,
        isSelected,
      });
    }

    return days;
  }, [viewMonth, timeframe, customDate]);

  const handleSelectDate = (dateStr: string) => {
    onTimeframeChange('custom', dateStr);
    setIsCalendarOpen(false);
  };

  const handlePrevMonth = () => {
    setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1));
  };

  const isHero = variant === 'hero';

  return (
    <div className={`relative flex flex-col items-end gap-1.5 ${className}`}>
      {/* Primary Control Group */}
      <div className={`flex flex-wrap items-center gap-2 p-1.5 rounded-2xl backdrop-blur-md transition-all ${
        isHero
          ? 'bg-white/10 border border-white/20 shadow-md'
          : 'bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 shadow-xs'
      }`}>
        
        {/* Preset Timeframe Selector */}
        <div className={`flex rounded-xl p-1 gap-0.5 ${
          isHero ? 'bg-black/20' : 'bg-slate-100 dark:bg-slate-900/60'
        }`}>
          {(['today', 'week', 'month', 'year'] as const).map(tf => {
            const isActive = timeframe === tf;
            return (
              <button
                key={tf}
                onClick={() => onTimeframeChange(tf, null)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  isActive
                    ? isHero
                      ? 'bg-white text-blue-900 shadow-sm font-bold'
                      : 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-xs font-bold'
                    : isHero
                      ? 'text-blue-100 hover:text-white hover:bg-white/10'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tf === 'today' ? 'Today' : tf === 'week' ? 'This Week' : tf === 'month' ? 'This Month' : 'This Year'}
              </button>
            );
          })}
        </div>

        {/* Calendar Picker Trigger Button */}
        <div className="relative z-30" ref={calendarRef}>
          <button
            onClick={() => setIsCalendarOpen(!isCalendarOpen)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
              timeframe === 'custom'
                ? isHero
                  ? 'bg-amber-400 text-blue-950 border-amber-300 shadow-sm font-bold'
                  : 'bg-amber-500 text-white border-amber-400 shadow-sm font-bold'
                : isHero
                  ? 'bg-white/15 hover:bg-white/25 text-white border-white/20 active:scale-95'
                  : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
            title="Pick an exact date on the calendar"
          >
            <CalendarIcon size={13} className={timeframe === 'custom' ? 'text-blue-950 dark:text-white' : 'text-blue-200 dark:text-slate-400'} />
            <span>{timeframe === 'custom' ? 'Custom Date' : 'Calendar'}</span>
          </button>

          {/* Interactive Calendar Popover */}
          {isCalendarOpen && (
            <div className="absolute right-0 top-full mt-2 w-72 bg-white dark:bg-[#111827] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-4 z-[999] animate-in fade-in zoom-in-95 duration-150 text-slate-900 dark:text-slate-100">
              {/* Popover Header: Month Navigator */}
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                <button
                  onClick={handlePrevMonth}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {viewMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
                </div>
                <button
                  onClick={handleNextMonth}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Days of Week Header */}
              <div className="grid grid-cols-7 gap-1 text-center mb-1">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => (
                  <span key={d} className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">
                    {d}
                  </span>
                ))}
              </div>

              {/* Calendar Days Grid */}
              <div className="grid grid-cols-7 gap-1">
                {calendarGrid.map((item, idx) => {
                  if (!item.isCurrentMonth) {
                    return <div key={`empty-${idx}`} className="h-7 w-7" />;
                  }

                  return (
                    <button
                      key={item.dateStr}
                      onClick={() => handleSelectDate(item.dateStr)}
                      className={`h-7 w-7 rounded-lg text-xs font-semibold flex items-center justify-center relative transition-all cursor-pointer ${
                        item.isSelected
                          ? 'bg-blue-600 text-white font-bold shadow-sm scale-105'
                          : item.isToday
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold border border-blue-400/40'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                      title={item.isToday ? `${item.dateStr} (Today)` : item.dateStr}
                    >
                      {item.day}
                      {item.isToday && !item.isSelected && (
                        <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-blue-500" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quick Presets & Clear Footer */}
              <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                <button
                  onClick={() => {
                    onTimeframeChange('today', null);
                    setIsCalendarOpen(false);
                  }}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Select Today ({new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short' })})
                </button>
                {timeframe === 'custom' && (
                  <button
                    onClick={() => {
                      onTimeframeChange('today', null);
                      setIsCalendarOpen(false);
                    }}
                    className="flex items-center gap-0.5 text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <X size={12} /> Clear Filter
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Refresh Button */}
        <button
          onClick={onRefresh}
          className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold text-xs rounded-xl transition-all border cursor-pointer active:scale-95 ${
            isHero
              ? 'bg-white/15 hover:bg-white/25 text-white border-white/20'
              : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
          }`}
          title="Refresh pulse data"
        >
          <RefreshCw size={13} className={`${isRefreshing ? 'animate-spin text-white' : isHero ? 'text-blue-200' : 'text-slate-400'} transition-colors`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Exact Date Range Detail Badge */}
      <div className={`flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full transition-all ${
        isHero
          ? 'bg-black/25 text-blue-100 border border-white/10'
          : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60'
      }`}>
        <CalendarIcon size={11} className={isHero ? 'text-blue-300' : 'text-blue-500'} />
        <span>Filtered Date:</span>
        <span className={`font-bold ${isHero ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
          {displayLabel}
        </span>
        {timeframe === 'custom' && (
          <button
            onClick={() => onTimeframeChange('today', null)}
            className="ml-1 hover:text-red-300 cursor-pointer"
            title="Reset to Today"
          >
            <X size={11} />
          </button>
        )}
      </div>
    </div>
  );
}
