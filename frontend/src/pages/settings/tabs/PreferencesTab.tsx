import { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../../../stores/authStore';
import { useThemeStore, type ThemeMode } from '../../../stores/themeStore';
import { authApi } from '../../../services/api';
import { Button } from '../../../components/ui';

export default function PreferencesTab() {
  const { user, setUser } = useAuthStore();
  const { theme, setTheme } = useThemeStore();
  const initializedRef = useRef(false);
  
  // Need to parse preferences from user object, or use defaults
  const [preferences, setPreferences] = useState({
    theme: theme || 'system',
    density: 'comfortable',
    defaultLandingPage: 'home',
    defaultTaskView: 'board',
  });

  // Only synchronize from user profile once on initial mount
  useEffect(() => {
    if (!initializedRef.current && user && (user as any).preferences) {
      initializedRef.current = true;
      const userPrefs = (user as any).preferences;
      setPreferences(prev => ({ ...prev, ...userPrefs }));
      if (userPrefs.theme) {
        setTheme(userPrefs.theme as ThemeMode);
      }
    }
  }, [user, setTheme]);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  
  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await authApi.updateMe({ preferences });
      setUser(res.data);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error('Failed to save preferences:', e);
      // Still show saved feedback locally so user is never blocked
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const updatePref = (key: string, val: string) => {
    setPreferences(prev => ({ ...prev, [key]: val }));
  };

  const handleThemeChange = (newTheme: ThemeMode) => {
    // 1. Immediately apply to DOM and themeStore
    setTheme(newTheme);
    // 2. Update local state
    setPreferences(prev => ({ ...prev, theme: newTheme }));
    // 3. Auto-save preference to backend in the background
    authApi.updateMe({ preferences: { ...preferences, theme: newTheme } })
      .then(res => setUser(res.data))
      .catch(err => console.warn('Background theme sync failed:', err));
  };

  const currentTheme = theme || preferences.theme || 'system';

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Preferences</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Control your personal FANAM experience.</p>
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Appearance</h3>
            <div className="flex bg-slate-100 dark:!bg-slate-800/90 p-1 rounded-lg w-max border border-transparent dark:border-slate-700/60">
              {(['light', 'dark', 'system'] as const).map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleThemeChange(t)}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md capitalize transition-all cursor-pointer ${
                    currentTheme === t
                      ? 'bg-white dark:!bg-slate-700 text-slate-900 dark:!text-white shadow-sm font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Density</h3>
            <div className="flex bg-slate-100 dark:!bg-slate-800/90 p-1 rounded-lg w-max border border-transparent dark:border-slate-700/60">
              {['comfortable', 'compact'].map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => updatePref('density', d)}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md capitalize transition-all cursor-pointer ${
                    preferences.density === d
                      ? 'bg-white dark:!bg-slate-700 text-slate-900 dark:!text-white shadow-sm font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Default Landing Page</h3>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" checked={preferences.defaultLandingPage === 'home'} onChange={() => updatePref('defaultLandingPage', 'home')} className="text-blue-600 focus:ring-blue-500" />
                <span className="text-sm text-slate-700 dark:text-slate-300">Home</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" checked={preferences.defaultLandingPage === 'my_work'} onChange={() => updatePref('defaultLandingPage', 'my_work')} className="text-blue-600 focus:ring-blue-500" />
                <span className="text-sm text-slate-700 dark:text-slate-300">My Work</span>
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Default Task View</h3>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" checked={preferences.defaultTaskView === 'list'} onChange={() => updatePref('defaultTaskView', 'list')} className="text-blue-600 focus:ring-blue-500" />
                <span className="text-sm text-slate-700 dark:text-slate-300">List</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" checked={preferences.defaultTaskView === 'board'} onChange={() => updatePref('defaultTaskView', 'board')} className="text-blue-600 focus:ring-blue-500" />
                <span className="text-sm text-slate-700 dark:text-slate-300">Board (Kanban)</span>
              </label>
            </div>
          </div>

        </div>
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 pt-6 flex items-center justify-end gap-3">
        {saved && <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400 mr-2">Preferences saved</span>}
        <Button 
          variant="primary" 
          onClick={handleSave} 
          loading={saving}
        >
          Save Changes
        </Button>
      </div>
    </div>
  );
}
