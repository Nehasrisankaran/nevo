import React from 'react';
import { cn } from '../../utils';


export type TaskSource = 'fanam' | 'sharepoint_task' | string;

interface SourceBadgeProps {
  source: TaskSource;
  className?: string;
  showIcon?: boolean;
}

export const SourceBadge: React.FC<SourceBadgeProps> = ({ source, className, showIcon = true }) => {
  const isSharePoint = source === 'sharepoint' || source === 'sharepoint_task';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide border transition-all',
        isSharePoint
          ? 'bg-teal-50 text-teal-800 border-teal-200'
          : 'bg-blue-50 text-blue-800 border-blue-200',
        className
      )}
    >
      {showIcon && (
        <span
          className={cn(
            'w-1.5 h-1.5 rounded-full',
            isSharePoint ? 'bg-teal-600' : 'bg-blue-600'
          )}
        />
      )}
      <span>{isSharePoint ? 'SharePoint' : 'Fanam DB'}</span>
    </span>
  );
};
