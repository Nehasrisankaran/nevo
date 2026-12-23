import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeState {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeMode) => void;
  initTheme: () => void;
}

const STORAGE_KEY = 'fanam_theme';

export function applyThemeToDOM(theme: ThemeMode): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';

  const root = document.documentElement;
  const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && systemPrefersDark);

  if (isDark) {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
  }

  return isDark ? 'dark' : 'light';
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: (typeof window !== 'undefined' && (localStorage.getItem(STORAGE_KEY) as ThemeMode)) || 'system',
  resolvedTheme: 'light',

  setTheme: (newTheme: ThemeMode) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, newTheme);
    }
    const resolved = applyThemeToDOM(newTheme);
    set({ theme: newTheme, resolvedTheme: resolved });
  },

  initTheme: () => {
    if (typeof window === 'undefined') return;

    const saved = (localStorage.getItem(STORAGE_KEY) as ThemeMode) || get().theme || 'system';
    const resolved = applyThemeToDOM(saved);
    set({ theme: saved, resolvedTheme: resolved });

    // Listen for OS theme changes when 'system' is selected
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (get().theme === 'system') {
        const currentResolved = applyThemeToDOM('system');
        set({ resolvedTheme: currentResolved });
      }
    };

    mediaQuery.removeEventListener('change', handleChange);
    mediaQuery.addEventListener('change', handleChange);
  },
}));
