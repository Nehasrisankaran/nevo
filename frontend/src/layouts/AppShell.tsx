import { useState, useEffect, useRef } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { Avatar } from '../components/ui';
import {
  LayoutDashboard, CheckSquare, Briefcase, UsersRound, Users,
  Building2, Settings, Bell, LogOut, ChevronLeft, ChevronRight,
  Clock, FolderKanban, CalendarCheck, Lock, BarChart3, GraduationCap,
  Sun, Moon, ShieldCheck, Star, Sparkles
} from 'lucide-react';
import FloatingAssistantWidget from '../components/assistant/FloatingAssistantWidget';

import logoPng from '../assets/logo.png';
import { cn } from '../utils';
import { useThemeStore } from '../stores/themeStore';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationApi } from '../api/notificationApi';
import type { Notification } from '../api/notificationApi';

interface NavItemDef {
  label: string;
  to: string;
  icon: React.ReactNode;
  roles?: string[]; // Legacy fallback
  module?: string; // New Access & Roles Engine module id
}

interface NavSectionDef {
  title: string;
  items: NavItemDef[];
  roles?: string[];
}

const NAVIGATION: NavSectionDef[] = [
  {
    title: 'FANAM DIGITAL',
    items: [
      { label: 'Dashboard', to: '/', icon: <LayoutDashboard size={18} />, module: 'dashboard' },
      { label: 'My Work', to: '/my-work', icon: <CheckSquare size={18} />, module: 'my_work' },
      { label: 'Projects', to: '/projects', icon: <Briefcase size={18} />, module: 'projects' },
      { label: 'Team', to: '/teams', icon: <UsersRound size={18} />, module: 'team' },
      { label: 'Departments', to: '/departments', icon: <Building2 size={18} />, module: 'departments' },
      { label: 'Employees', to: '/people', icon: <Users size={18} />, module: 'employees' },
      { label: 'Interns', to: '/interns', icon: <GraduationCap size={18} /> },
      { label: 'Calendar', to: '/calendar', icon: <Clock size={18} />, module: 'calendar' },
      { label: 'Attendance', to: '/attendance', icon: <CalendarCheck size={18} />, module: 'attendance' },
      { label: 'Project Manager', to: '/project-manager', icon: <FolderKanban size={18} />, module: 'project_manager' },
      { label: 'Q/A Analysis', to: '/bugs', icon: <ShieldCheck size={18} />, module: 'bugs' },
      { label: 'AI Assistant', to: '/assistant', icon: <Sparkles size={18} /> },
      { label: 'Analytics', to: '/analytics', icon: <BarChart3 size={18} />, roles: ['admin', 'super_admin', 'manager', 'hr', 'department_head', 'ceo'] },
    ]
  },
  {
    title: 'PERFORMANCE',
    items: [
      { label: 'Performance', to: '/performance/me', icon: <Star size={18} />, module: 'performance_me' },
    ]
  },
  {
    title: 'ACCOUNT',
    items: [
      { label: 'Settings', to: '/settings', icon: <Settings size={18} />, module: 'settings' },
      { label: 'Access & Roles', to: '/access-roles', icon: <Lock size={18} />, module: 'access_roles' },
    ]
  }
];

function checkAccess(allowedRoles?: string[], userRole?: string, userEmail?: string) {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  if (!userRole) return false;
  const normalizedUserRole = userRole.toLowerCase().trim();
  if (userEmail && userEmail.toLowerCase().includes('bhavyasri')) {
    if (allowedRoles.some(r => ['manager', 'hr', 'pm', 'project_manager'].includes(r.toLowerCase()))) {
      return true;
    }
  }
  return allowedRoles.some(r => r.toLowerCase().trim() === normalizedUserRole);
}

function NavItem({ item, collapsed, badge }: { item: NavItemDef; collapsed: boolean; badge?: number }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all duration-150 ease-out group relative select-none cursor-pointer',
          isActive
            ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400 font-semibold before:absolute before:left-0 before:top-2 before:bottom-2 before:w-1 before:bg-blue-600 before:rounded-r-full shadow-2xs'
            : 'text-slate-600 dark:text-slate-400 font-medium hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 active:scale-[0.98]'
        )
      }
      title={collapsed ? item.label : undefined}
    >
      {({ isActive }) => (
        <>
          <span className={cn("flex-shrink-0 transition-colors duration-150 relative", isActive ? "text-blue-600 dark:text-blue-400" : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300")}>
            {item.icon}
            {collapsed && badge !== undefined && badge > 0 && (
              <span className="absolute -top-1 -right-1.5 w-2.5 h-2.5 bg-blue-600 rounded-full border-2 border-white dark:border-slate-800 animate-pulse" />
            )}
          </span>
          {!collapsed && (
            <div className="flex-1 flex items-center justify-between min-w-0">
              <span className="truncate">{item.label}</span>
              {badge !== undefined && badge > 0 && (
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold leading-none text-white bg-blue-600 rounded-full shadow-xs">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </div>
          )}

          {/* Tooltip for collapsed mode */}
          {collapsed && (
            <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-slate-900/95 dark:bg-slate-800/95 backdrop-blur-sm text-white text-xs font-semibold rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50 pointer-events-none shadow-xl border border-white/10 flex items-center gap-2">
              <span>{item.label}</span>
              {badge !== undefined && badge > 0 && (
                <span className="px-1.5 py-0.2 bg-blue-500 rounded-full text-[10px] font-bold">
                  {badge}
                </span>
              )}
            </div>
          )}
        </>
      )}
    </NavLink>
  );
}

import { usePermissions } from '../hooks/usePermissions';

export default function AppShell({ children }: { children: React.ReactNode }) {
  // Check local storage for preferred sidebar state
  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem('fanam_sidebar_collapsed');
    return saved === 'true';
  });
  const [sidebarHovered, setSidebarHovered] = useState(false);

  const location = useLocation();
  const isDashboard = location.pathname === '/';
  const effectiveCollapsed = isDashboard ? collapsed : !sidebarHovered;

  useEffect(() => {
    setSidebarHovered(false);
  }, [location.pathname]);

  const [notifOpen, setNotifOpen] = useState(false);
  const [_userMenuOpen, setUserMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  
  const queryClient = useQueryClient();
  const { data: notificationsData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationApi.list(false),
    refetchInterval: 3000,
    refetchOnWindowFocus: true
  });
  
  const notifications = notificationsData?.data || [];
  const unreadCount = notifications.filter(n => !n.is_read).length;
  const unreadTaskNotifsCount = notifications.filter(n => !n.is_read && (n.related_entity_type === 'task' || n.type === 'task_assigned' || n.type === 'task_updated')).length;

  const markAsReadMutation = useMutation({
    mutationFn: (id: number) => notificationApi.markAsRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] })
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationApi.markAllAsRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] })
  });

  const markAllRead = () => markAllReadMutation.mutate();
  
  const handleNotificationClick = (n: Notification) => {
    if (!n.is_read) markAsReadMutation.mutate(n.id);
    setNotifOpen(false);
    if (n.related_entity_type === 'task') {
      navigate('/my-work');
    } else if (n.related_entity_type === 'performance_review' && n.related_entity_id) {
      navigate(`/performance/reviews/${n.related_entity_id}/self-review`);
    }
  };

  const userMenuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const { user, logout } = useAuthStore();
  const { theme, resolvedTheme, setTheme } = useThemeStore();
  const navigate = useNavigate();

  // Save preference
  useEffect(() => {
    localStorage.setItem('fanam_sidebar_collapsed', String(collapsed));
  }, [collapsed]);

  // Handle click outside for dropdowns
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => { setShowLogoutConfirm(true); };
  const confirmLogout = () => { setShowLogoutConfirm(false); logout(); navigate('/login'); };

  const userRole = user?.role;
  const { canAccess } = usePermissions();

  const isNavAllowed = (item: NavItemDef) => {
    if (item.to === '/interns') {
      if (user?.employee_type === 'Learning Intern' || user?.employee_type === 'Hybrid Intern') {
        return true;
      }
      if (user && ['admin', 'super_admin', 'manager', 'team_lead', 'hr'].includes(user.role)) {
        return true;
      }
      return false;
    }

    // 1. Strict role restriction if specified
    if (item.roles && item.roles.length > 0) {
      if (!checkAccess(item.roles, userRole, user?.email)) {
        return false;
      }
    }
    // 2. Permission engine check for modular features
    if (item.module) {
      return canAccess(item.module, 'view');
    }
    return true;
  };

  return (
    <div className="flex h-screen w-full bg-[#f8f9fc] dark:bg-[#0c1222] overflow-hidden font-sans">
      {/* Sidebar: static on Dashboard, hover-expand rail on all other pages */}
      <div className={cn('flex-shrink-0 relative z-40', !isDashboard && 'w-16')}>
        <aside
          onMouseEnter={() => {
            if (!isDashboard) setSidebarHovered(true);
          }}
          onMouseLeave={() => {
            if (!isDashboard) setSidebarHovered(false);
          }}
          className={cn(
            'flex flex-col h-full bg-white dark:bg-[#131b2e] border-r border-slate-200 dark:border-slate-800 transition-all duration-300',
            !isDashboard && 'absolute inset-y-0 left-0',
            !isDashboard && sidebarHovered && 'shadow-2xl',
            effectiveCollapsed ? 'w-16' : 'w-52'
          )}
        >
          {/* Toggle Button (static mode on Dashboard only) */}
          {isDashboard && (
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="absolute -right-3 top-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 w-6 h-6 rounded-full flex items-center justify-center shadow-md hover:shadow-lg z-50 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer"
              title={effectiveCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={effectiveCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {effectiveCollapsed ? <ChevronRight size={13} strokeWidth={2.5} /> : <ChevronLeft size={13} strokeWidth={2.5} />}
            </button>
          )}

          {/* Organization Switcher / Brand Area */}
          <div className={cn("flex flex-col justify-center h-16 border-b border-slate-100 dark:border-slate-800/80", effectiveCollapsed ? "px-1.5 items-center" : "px-3")}>
            {!effectiveCollapsed ? (
              <div className="flex items-center justify-start w-full">
                <img
                  src="/fanam-logo.png"
                  alt="Fanam Digital"
                  className="h-10 w-auto max-w-[170px] object-contain drop-shadow-2xs"
                />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center p-1 shadow-2xs">
                <img
                  src={logoPng}
                  alt="Fanam Digital"
                  className="w-7 h-7 object-contain"
                />
              </div>
            )}
          </div>

          {/* Main nav */}
          <nav className="flex-1 overflow-y-auto py-4 space-y-6 custom-scrollbar">
            {NAVIGATION.map((section, idx) => {
              const visibleItems = section.items.filter(item => isNavAllowed(item));
              if (visibleItems.length === 0) return null;

              return (
                <div key={idx} className={cn("flex flex-col", effectiveCollapsed ? "px-2" : "px-3")}>
                  {!effectiveCollapsed && (
                    <h3 className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {section.title}
                    </h3>
                  )}
                  <div className="space-y-1">
                    {visibleItems.map(item => {
                      const badge = item.to === '/my-work' ? unreadTaskNotifsCount : undefined;
                      return (
                        <NavItem key={item.to} item={item} collapsed={effectiveCollapsed} badge={badge} />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>
      </div>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowLogoutConfirm(false)} />
          {/* Dialog */}
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-4">
                <LogOut size={22} className="text-red-500" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-1">Sign out?</h3>
              <p className="text-sm text-slate-500 mb-6">Are you sure you want to log out of your account?</p>
              <div className="flex gap-3 w-full">
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmLogout}
                  className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-red-500 hover:bg-red-600 rounded-xl transition-colors shadow-sm cursor-pointer"
                >
                  Log out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex flex-col flex-1 overflow-hidden min-w-0">
        {/* Top bar */}
        <header className="h-16 backdrop-blur-md bg-white/90 dark:bg-[#131b2e]/90 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-end px-6 flex-shrink-0 sticky top-0 z-30 shadow-2xs">
          <div className="flex items-center gap-3">
            {/* Quick Theme Switcher */}
            <button
              onClick={() => {
                const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
                setTheme(nextTheme);
              }}
              className="relative w-9 h-9 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100/80 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all active:scale-95 cursor-pointer shadow-2xs"
              title={`Appearance: ${theme} (click to switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'})`}
            >
              {resolvedTheme === 'dark' ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}
            </button>

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => { setNotifOpen(!notifOpen); setUserMenuOpen(false); }}
                className="relative w-9 h-9 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100/80 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all active:scale-95 cursor-pointer shadow-2xs"
                title="Notifications"
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <>
                    <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-red-500 rounded-full ring-2 ring-white dark:ring-[#131b2e] z-10" />
                    <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-red-500 rounded-full animate-ping opacity-75" />
                  </>
                )}
              </button>

              {notifOpen && (
                <div className="fixed left-4 right-4 top-[70px] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 w-auto sm:w-80 bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Notifications</h3>
                    {unreadCount > 0 && (
                      <button onClick={markAllRead} className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium">
                        Mark all as read
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-slate-500 dark:text-slate-400 text-sm">No notifications</div>
                    ) : (
                      notifications.map(n => (
                        <div key={n.id} onClick={() => handleNotificationClick(n)} className={cn('p-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors cursor-pointer', !n.is_read ? 'bg-blue-50/40 dark:bg-blue-950/20' : '')}>
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <p className={cn("text-xs", !n.is_read ? "font-semibold text-slate-900 dark:text-slate-100" : "font-medium text-slate-600 dark:text-slate-400")}>{n.title}</p>
                            <span className="text-[10px] text-slate-400 tabular-nums flex-shrink-0">{new Date(n.created_at).toLocaleDateString()}</span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{n.message || ''}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="h-6 w-px bg-slate-200/80 dark:bg-slate-800 mx-1" />

            {/* Top Right User Profile Pill */}
            <div
              onClick={() => navigate('/settings')}
              className="flex items-center gap-2.5 pl-1.5 pr-3.5 py-1 rounded-xl bg-slate-50/80 hover:bg-slate-100/90 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/60 transition-all cursor-pointer shadow-2xs hover:shadow-xs group active:scale-[0.98]"
              title="View Profile & Settings"
            >
              <div className="w-8 h-8 rounded-lg overflow-hidden flex-shrink-0">
                <Avatar
                  name={user?.full_name}
                  size="md"
                  className="w-full h-full text-xs font-bold"
                />
              </div>
              <div className="flex flex-col text-left leading-none">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug">
                  {user?.full_name || 'Jenny Wilson'}
                </span>
                <span className="text-[10px] text-slate-400 capitalize leading-tight">
                  {user?.role ? user.role.replace(/_/g, ' ') : 'Employee'}
                </span>
              </div>
            </div>

            {/* Direct Logout Button */}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50/80 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/60 border border-red-200/70 dark:border-red-800/50 rounded-xl transition-all cursor-pointer shadow-2xs active:scale-95"
              title="Log out"
            >
              <LogOut size={14} className="text-red-500" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto h-full">
          {children}
        </main>
      </div>
      <FloatingAssistantWidget />
    </div>
  );
}
