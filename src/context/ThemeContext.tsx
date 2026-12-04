import React, { createContext, useContext, useState, useLayoutEffect } from 'react';

export type ColorTheme = 'ocean' | 'gold' | 'emerald' | 'sapphire' | 'amber';

export interface ThemeMeta {
  id: ColorTheme;
  name: string;
  subtitle: string;
  swatchColor: string;
  secondarySwatchColor: string;
  lightMetaColor: string;
  darkMetaColor: string;
}

export const THEME_OPTIONS: ThemeMeta[] = [
  {
    id: 'ocean',
    name: 'Sea-Blue & Aqua',
    subtitle: 'Coastal ocean canvas',
    swatchColor: '#0284c7',
    secondarySwatchColor: '#0b4f6c',
    lightMetaColor: '#0284c7',
    darkMetaColor: '#020617'
  },
  {
    id: 'gold',
    name: 'Gold & White',
    subtitle: 'Clean ivory & warm gold',
    swatchColor: '#f59e0b',
    secondarySwatchColor: '#ffffff',
    lightMetaColor: '#facc15',
    darkMetaColor: '#0b0a08'
  },
  {
    id: 'emerald',
    name: 'Mint Emerald',
    subtitle: 'Crisp botanical green',
    swatchColor: '#059669',
    secondarySwatchColor: '#d1fae5',
    lightMetaColor: '#059669',
    darkMetaColor: '#04100c'
  },
  {
    id: 'sapphire',
    name: 'Royal Sapphire',
    subtitle: 'Executive deep blue',
    swatchColor: '#2563eb',
    secondarySwatchColor: '#dbeafe',
    lightMetaColor: '#2563eb',
    darkMetaColor: '#050914'
  },
  {
    id: 'amber',
    name: 'Sunset Amber',
    subtitle: 'Warm tangerine glow',
    swatchColor: '#ea580c',
    secondarySwatchColor: '#ffedd5',
    lightMetaColor: '#ea580c',
    darkMetaColor: '#120a06'
  }
];

interface ThemeContextType {
  theme: ColorTheme;
  setTheme: (theme: ColorTheme) => void;
  isDark: boolean;
  toggleDark: () => void;
  activeThemeMeta: ThemeMeta;
  primaryColorClass: string;
  primaryBgClass: string;
  primaryHoverBgClass: string;
  badgeBgClass: string;
}

const VALID_THEMES: ColorTheme[] = ['ocean', 'gold', 'emerald', 'sapphire', 'amber'];

function getThemeMeta(theme: ColorTheme): ThemeMeta {
  return THEME_OPTIONS.find((item) => item.id === theme) || THEME_OPTIONS[0];
}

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

  const meta = getThemeMeta(theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isDark ? meta.darkMetaColor : meta.lightMetaColor);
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
    setIsDark((prev) => {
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

  const activeThemeMeta = getThemeMeta(theme);

  // Contrast-safe semantic styling helpers backed by CSS variables
  const primaryColorClass = 'bb-theme-text';
  const primaryBgClass = 'bb-btn-cta';
  const primaryHoverBgClass = '';
  const badgeBgClass = 'bb-theme-soft-badge';

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        isDark,
        toggleDark,
        activeThemeMeta,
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
