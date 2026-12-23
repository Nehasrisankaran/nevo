import { useAuthStore } from '../../stores/authStore';
import { cn } from '../../utils';
import { Sliders, Shield } from 'lucide-react';

interface SettingsSection {
  title: string;
  items: {
    id: string;
    label: string;
    icon: React.ReactNode;
    roles?: string[];
  }[];
  roles?: string[];
}

const SETTINGS_NAVIGATION: SettingsSection[] = [
  {
    title: 'PERSONAL',
    items: [
      { id: 'preferences', label: 'Preferences', icon: <Sliders size={16} /> },
      { id: 'security', label: 'Security', icon: <Shield size={16} /> },
    ],
  },
];


function checkAccess(allowedRoles?: string[], userRole?: string) {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  if (!userRole) return false;
  return allowedRoles.includes(userRole);
}

interface SettingsLayoutProps {
  activeTab: string;
  onTabChange: (tabId: string) => void;
  children: React.ReactNode;
}

export default function SettingsLayout({ activeTab, onTabChange, children }: SettingsLayoutProps) {
  const { user } = useAuthStore();
  const userRole = user?.role;

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#131b2e]">
      {/* Settings Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 px-8 py-6 flex-shrink-0 bg-white dark:bg-[#131b2e]">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Manage your Fanam Digital experience and organization.</p>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Compact Navigation */}
        <div className="w-64 border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex-shrink-0 overflow-y-auto custom-scrollbar p-4 space-y-6">
          {SETTINGS_NAVIGATION.map((section) => {
            if (!checkAccess(section.roles, userRole)) return null;

            const visibleItems = section.items.filter((item) => checkAccess(item.roles, userRole));
            if (visibleItems.length === 0) return null;

            return (
              <div key={section.title} className="flex flex-col">
                <h3 className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {section.title}
                </h3>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => onTabChange(item.id)}
                        className={cn(
                          'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors text-left border-2',
                          isActive
                            ? 'bg-blue-50 text-blue-800 font-semibold border-blue-600 shadow-xs'
                            : 'text-slate-600 border-transparent hover:bg-slate-200/50 hover:text-slate-900'
                        )}
                      >
                        <span className={cn(isActive ? 'text-blue-600' : 'text-slate-400')}>
                          {item.icon}
                        </span>
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto bg-white dark:bg-[#131b2e] p-8 custom-scrollbar">
          <div className="max-w-3xl w-full">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
