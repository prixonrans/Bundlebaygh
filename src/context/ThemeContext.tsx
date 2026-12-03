import React, { createContext, useContext, useState, useLayoutEffect } from 'react';

export type ColorTheme = 'ocean' | 'gold' | 'emerald' | 'sapphire' | 'amber';

interface ThemeContextType {
  theme: ColorTheme;
  setTheme: (theme: ColorTheme) => void;
  isDark: boolean;
  toggleDark: () => void;
  primaryColorClass: string;
  primaryBgClass: string;
  primaryHoverBgClass: string;
  badgeBgClass: string;
}

const VALID_THEMES: ColorTheme[] = ['ocean', 'gold', 'emerald', 'sapphire', 'amber'];

const THEME_COLORS: Record<ColorTheme, string> = {
  ocean: '#0284c7',
  gold: '#d97706',
  emerald: '#059669',
  sapphire: '#2563eb',
  amber: '#ea580c'
};

function safeReadStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

function applyThemeToDom(theme: ColorTheme, isDark: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.classList.remove('theme-ocean', 'theme-gold', 'theme-emerald', 'theme-sapphire', 'theme-amber');
  root.classList.add(`theme-${theme}`);

  if (isDark) {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isDark ? '#0f172a' : THEME_COLORS[theme]);
  }
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ColorTheme>(() => {
    const saved = safeReadStorage('bundlebay_theme') as ColorTheme | null;
    if (saved && VALID_THEMES.includes(saved)) {
      return saved;
    }
    return 'ocean';
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = safeReadStorage('bundlebay_dark');
    if (saved !== null) {
      return saved === 'true';
    }
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    );
  });

  useLayoutEffect(() => {
    safeWriteStorage('bundlebay_theme', theme);
    safeWriteStorage('bundlebay_dark', isDark ? 'true' : 'false');
    applyThemeToDom(theme, isDark);
  }, [theme, isDark]);

  const toggleDark = () => {
    setIsDark(prev => {
      const next = !prev;
      safeWriteStorage('bundlebay_dark', next ? 'true' : 'false');
      applyThemeToDom(theme, next);
      return next;
    });
  };

  const setTheme = (t: ColorTheme) => {
    if (!VALID_THEMES.includes(t)) return;
    safeWriteStorage('bundlebay_theme', t);
    applyThemeToDom(t, isDark);
    setThemeState(t);
  };

  // Dynamic theme styling tokens (Ocean Sea-Blue & Aqua default)
  let primaryColorClass = 'text-sky-700 dark:text-cyan-400';
  let primaryBgClass = 'bg-sky-700 text-white';
  let primaryHoverBgClass = 'hover:bg-sky-800';
  let badgeBgClass = 'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/40 dark:text-cyan-300 dark:border-sky-800';

  if (theme === 'gold') {
    primaryColorClass = 'text-amber-600 dark:text-amber-400';
    primaryBgClass = 'bg-amber-600 text-white';
    primaryHoverBgClass = 'hover:bg-amber-700';
    badgeBgClass = 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
  } else if (theme === 'emerald') {
    primaryColorClass = 'text-emerald-600 dark:text-emerald-400';
    primaryBgClass = 'bg-emerald-600 text-white';
    primaryHoverBgClass = 'hover:bg-emerald-700';
    badgeBgClass = 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
  } else if (theme === 'sapphire') {
    primaryColorClass = 'text-blue-600 dark:text-blue-400';
    primaryBgClass = 'bg-blue-600 text-white';
    primaryHoverBgClass = 'hover:bg-blue-700';
    badgeBgClass = 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800';
  } else if (theme === 'amber') {
    primaryColorClass = 'text-orange-600 dark:text-orange-400';
    primaryBgClass = 'bg-orange-600 text-white';
    primaryHoverBgClass = 'hover:bg-orange-700';
    badgeBgClass = 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800';
  }

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        isDark,
        toggleDark,
        primaryColorClass,
        primaryBgClass,
        primaryHoverBgClass,
        badgeBgClass
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
