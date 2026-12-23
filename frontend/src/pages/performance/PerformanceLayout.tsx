import { NavLink, Outlet, useLocation, Navigate } from 'react-router-dom';
import { cn } from '../../utils';
import { useAuthStore } from '../../stores/authStore';
import GoalManagementPage from './GoalManagementPage';
import ManagerProactiveDashboardPage from './ManagerProactiveDashboardPage';
import ReviewCyclesPage from './ReviewCyclesPage';
import OrganizationDashboardPage from './OrganizationDashboardPage';
import PerformanceDashboardPage from './PerformanceDashboardPage';

interface NavItemDef {
  label: string;
  path: string;
  roles?: string[];
  excludeRoles?: string[];
}

const PERFORMANCE_NAVIGATION: NavItemDef[] = [
  { 
    label: 'My Performance', 
    path: '/performance/me',
    excludeRoles: ['admin', 'super_admin', 'hr', 'ceo']
  },
  { label: 'Goals & OKRs', path: '/performance/goals' },
  { 
    label: 'Proactive Signals', 
    path: '/performance/manager/proactive', 
    roles: ['admin', 'super_admin', 'manager', 'hr', 'ceo', 'pm', 'project_manager'] 
  },
  { 
    label: 'Review Cycles', 
    path: '/performance/review-cycles', 
    roles: ['admin', 'super_admin', 'hr', 'ceo'] 
  },
  { 
    label: 'Org Analytics', 
    path: '/performance/organization', 
    roles: ['admin', 'super_admin', 'manager', 'hr', 'ceo', 'pm', 'project_manager'] 
  },
];

function checkAccess(allowedRoles?: string[], excludeRoles?: string[], userRole?: string, userEmail?: string) {
  const normalized = (userRole || '').toLowerCase().trim();
  const isBhavyasri = Boolean(userEmail && userEmail.toLowerCase().includes('bhavyasri'));

  // If role is excluded (or bhavyasri who acts as HR/Admin)
  if (excludeRoles && excludeRoles.length > 0) {
    if (excludeRoles.some(r => r.toLowerCase().trim() === normalized)) return false;
    if (isBhavyasri && excludeRoles.some(r => ['admin', 'super_admin', 'hr', 'ceo'].includes(r.toLowerCase()))) {
      return false;
    }
  }

  if (!allowedRoles || allowedRoles.length === 0) return true;
  if (!userRole && !isBhavyasri) return false;

  if (isBhavyasri) {
    if (allowedRoles.some(r => ['manager', 'hr', 'pm', 'project_manager'].includes(r.toLowerCase()))) {
      return true;
    }
  }
  return allowedRoles.some(r => r.toLowerCase().trim() === normalized);
}

export default function PerformanceLayout() {
  const { user } = useAuthStore();
  const location = useLocation();
  const userRole = (user?.role || '').toLowerCase();
  const userEmail = user?.email || '';

  const isDeepRoute = location.pathname.includes('/reviews/');

  const filteredNavigation = PERFORMANCE_NAVIGATION.filter(
    item => checkAccess(item.roles, item.excludeRoles, userRole, userEmail)
  );

  const isAdminSide = ['admin', 'super_admin', 'hr', 'ceo'].includes(userRole) || userEmail.toLowerCase().includes('bhavyasri');

  // If on base /performance or admin accesses /performance/me which is hidden for them
  const isAtMeRoute = location.pathname === '/performance' || location.pathname === '/performance/' || (isAdminSide && location.pathname === '/performance/me');
  if (isAtMeRoute && filteredNavigation.length > 0) {
    return <Navigate to={filteredNavigation[0].path} replace />;
  }

  // Active tab determines the title on top during navigation
  const currentTab = filteredNavigation.find(
    item => location.pathname === item.path || (item.path !== '/performance/me' && location.pathname.startsWith(item.path))
  ) || filteredNavigation[0];

  const currentTabTitle = currentTab?.label || 'Performance';

  return (
    <div className="flex flex-col h-full w-full bg-[#f8fafc] dark:bg-[#0b0f19] overflow-hidden font-sans">
      {/* Top Navigation Bar with dynamic header title changing based on tab */}
      {!isDeepRoute && (
        <div className="bg-white/95 dark:bg-[#131b2e]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 shrink-0 px-8 py-3.5 shadow-2xs z-10">
          <div className="w-full flex items-center justify-between gap-6">
            {/* Left Section Module Title */}
            <div className="flex items-center shrink-0 select-none">
              <span className="font-bold text-slate-900 dark:text-white text-base tracking-tight font-display">
                Performance
              </span>
            </div>

            {/* Horizontal Nav Tabs */}
            <nav className="flex items-center gap-1.5 sm:gap-3 overflow-x-auto custom-scrollbar py-0.5">
              {filteredNavigation.map((item) => {
                const isActive = location.pathname === item.path || (item.path !== '/performance/me' && location.pathname.startsWith(item.path));
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={cn(
                      "flex items-center px-3.5 py-1.5 text-sm transition-all whitespace-nowrap cursor-pointer select-none rounded-xl",
                      isActive
                        ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs border border-slate-200/60 dark:border-slate-700/60"
                        : "text-slate-600 dark:text-slate-400 font-medium hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    )}
                  >
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area - Components rendered in one page */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-8 py-8 w-full space-y-6 relative">
        {isDeepRoute ? (
          <Outlet />
        ) : (
          <div className="w-full">
            {currentTab?.path === '/performance/goals' && <GoalManagementPage />}
            {currentTab?.path === '/performance/manager/proactive' && <ManagerProactiveDashboardPage />}
            {currentTab?.path === '/performance/review-cycles' && <ReviewCyclesPage />}
            {currentTab?.path === '/performance/organization' && <OrganizationDashboardPage />}
            {currentTab?.path === '/performance/me' && <PerformanceDashboardPage />}
          </div>
        )}
      </div>
    </div>
  );
}
