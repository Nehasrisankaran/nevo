import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';

interface EmployeeHeroBannerProps {
  taskCount?: number;
  filter?: React.ReactNode;
}

export function EmployeeHeroBanner({ taskCount = 0, filter }: EmployeeHeroBannerProps) {
  const { user } = useAuthStore();
  
  // Format greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  const fullName = user?.full_name || 'there';

  return (
    <div className="relative z-20 w-full rounded-2xl bg-gradient-to-r from-[#1e3a8a] via-[#1d4ed8] to-[#2563eb] shadow-[0_12px_30px_-8px_rgba(30,58,138,0.3)] border border-blue-400/25 mb-8">
      {/* Decorative Overlapping Semi-translucent Geometric Arches with its own overflow clipping */}
      <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none select-none">
        <div className="absolute right-0 bottom-0 top-0 w-full sm:w-7/12 flex justify-end opacity-35 sm:opacity-50">
        <svg
          className="h-full w-auto min-w-[340px] max-w-full"
          viewBox="0 0 420 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="xMaxYMax meet"
        >
          {/* Outer Wide Translucent Arch */}
          <path
            d="M230 200V80C230 35.8172 265.817 0 310 0C354.183 0 390 35.8172 390 80V200H230Z"
            fill="#BFDBFE"
            fillOpacity="0.22"
          />
          {/* Middle Vibrant Blue Arch */}
          <path
            d="M140 200V95C140 56.3401 171.34 25 210 25C248.66 25 280 56.3401 280 95V200H140Z"
            fill="#60A5FA"
            fillOpacity="0.38"
          />
          {/* Inner Grounded Luminous Arch */}
          <path
            d="M60 200V120C60 86.8629 86.8629 60 120 60C153.137 60 180 86.8629 180 120V200H60Z"
            fill="#38BDF8"
            fillOpacity="0.55"
          />
        </svg>
        </div>
      </div>

      {/* Content Container */}
      <div className="relative z-10 p-7 sm:p-9 md:py-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col items-start justify-center max-w-xl">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
            {greeting},<br />
            <span>{fullName}</span>
          </h1>
          <p className="text-blue-100 text-sm sm:text-base mt-3 font-normal max-w-md leading-relaxed">
            You have <span className="font-bold text-white">{taskCount}</span> {taskCount === 1 ? 'high priority task' : 'high priority tasks'} scheduled today
          </p>
          <Link
            to="/my-work"
            className="inline-flex items-center gap-2 px-6 py-2.5 mt-6 bg-white text-[#1e3a8a] text-xs sm:text-sm font-bold rounded-full shadow-md hover:shadow-xl hover:bg-blue-50 transition-all duration-200 hover:scale-105 active:scale-95 group cursor-pointer"
          >
            Review Tasks
            <ChevronRight size={15} strokeWidth={2.5} className="group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>

        {filter && (
          <div className="self-start lg:self-center z-20">
            {filter}
          </div>
        )}
      </div>
    </div>
  );
}
