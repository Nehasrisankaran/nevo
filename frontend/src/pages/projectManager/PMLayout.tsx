import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { 
  CheckSquare, Clock, FolderKanban, 
  AlertTriangle, Users, Activity, MessageSquare, 
  PieChart, Target, KeyRound
} from 'lucide-react';
import { cn } from '../../utils';
import { useAuthStore } from '../../stores/authStore';

const PM_NAVIGATION = [
  {
    group: 'Work',
    items: [
      { label: 'All Tasks', path: '/project-manager/all-tasks', icon: <CheckSquare size={18} /> },
      { label: 'Pending Today', path: '/project-manager/pending-today', icon: <Clock size={18} /> },
    ]
  },
  {
    group: 'Projects',
    items: [
      { label: 'Milestones', path: '/project-manager/milestones', icon: <Target size={18} /> },
      { label: 'Sprint Delays', path: '/project-manager/delivery-risks', icon: <AlertTriangle size={18} /> },
    ]
  },
  {
    group: 'People',
    items: [
      { label: 'Resource Utilization', path: '/project-manager/resource-utilization', icon: <Users size={18} /> },
      { label: 'Employee Evaluation', path: '/project-manager/employee-evaluation', icon: <Activity size={18} /> },
    ]
  },
  {
    group: 'Communication',
    restricted: true,
    items: [
      { label: 'Teams Replies', path: '/project-manager/teams-replies', icon: <MessageSquare size={18} /> },
      { label: 'Reminder History', path: '/project-manager/reminder-history', icon: <Clock size={18} /> },
    ]
  },
  {
    group: 'Insights',
    restricted: true,
    items: [
      { label: 'Executive Summary', path: '/project-manager/executive-summary', icon: <PieChart size={18} /> },
    ]
  },
  {
    group: 'System',
    restricted: true,
    items: [
      { label: 'Activity Log', path: '/project-manager/activity-log', icon: <Activity size={18} />, roles: ['manager', 'admin', 'project_manager', 'hr', 'employee'] },
      { label: 'Teams Token', path: '/project-manager/teams-token', icon: <KeyRound size={18} />, roles: ['manager', 'admin', 'project_manager', 'hr'], badge: 'Manager' },
    ]
  }
];

export default function PMLayout() {
  const location = useLocation();
  const { user } = useAuthStore();
  
  const userRole = (user?.role || '').toLowerCase();
  const isManager = userRole === 'manager' || userRole === 'admin' || userRole === 'project_manager';
  const isEmployee = userRole === 'employee';

  const filteredNavigation = PM_NAVIGATION
    .filter(group => {
      if (isEmployee && group.restricted) return false;
      return true;
    })
    .map(group => ({
      ...group,
      items: group.items.filter((item: any) => {
        // If item has explicit roles list, check if current user role is allowed
        if (item.roles) {
          return item.roles.includes(userRole);
        }
        return true;
      }),
    }))
    .filter(group => group.items.length > 0);

  return (
    <div className="flex h-full w-full bg-slate-50 dark:bg-[#0b0f19] overflow-hidden">
      {/* Module Sidebar */}
      <div className="w-64 flex-shrink-0 bg-white dark:bg-[#131b2e] border-r border-slate-200 dark:border-slate-800 h-full flex flex-col overflow-y-auto custom-scrollbar">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-blue-700 dark:text-blue-400">
            <FolderKanban size={24} className="flex-shrink-0" />
            <h2 className="font-bold text-sm tracking-wide">Project Manager</h2>
          </div>
        </div>
        
        <nav className="flex-1 p-3 space-y-6">
          {filteredNavigation.map((group, idx) => (
            <div key={idx}>
              <h3 className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.group}
              </h3>
              <div className="space-y-0.5">
                {group.items.map((item: any) => {
                  const isActive = location.pathname === item.path;
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all group border-2",
                        isActive 
                          ? "bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 font-semibold border-blue-600 dark:border-blue-500 shadow-xs"
                          : "text-slate-600 dark:text-slate-400 font-medium border-transparent hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60"
                      )}
                    >
                      <span className={cn("transition-colors shrink-0", isActive ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300")}>
                        {item.icon}
                      </span>
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.badge && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-800/60 uppercase tracking-wide shrink-0">
                          {item.badge}
                        </span>
                      )}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Module Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar relative bg-slate-50 dark:bg-[#0b0f19]">
        <Outlet />
      </div>
    </div>
  );
}
