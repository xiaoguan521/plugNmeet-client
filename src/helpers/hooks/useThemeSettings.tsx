import { useEffect } from 'react';

import { useAppDispatch, useAppSelector } from '../../store';
import { updateTheme } from '../../store/slices/roomSettingsSlice';
import { getConfigValue } from '../utils';

export const THEME_STORAGE_KEY = 'pnm-theme-preference';

// Daytime [07:00, 19:00) -> light theme; Nighttime [19:00, 07:00) -> dark theme.
export const resolveThemeByLocalTime = (now: Date = new Date()): 'light' | 'dark' => {
  const hour = now.getHours();
  return hour >= 7 && hour < 19 ? 'light' : 'dark';
};

export const resolveInitialTheme = (): 'light' | 'dark' => {
  const disableDarkMode = getConfigValue<boolean>('disableDarkMode', false, '');
  if (disableDarkMode) {
    return 'light';
  }

  let savedTheme: string | null = null;
  try {
    savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted WebViews.
  }
  if (savedTheme === 'light' || savedTheme === 'dark') {
    return savedTheme;
  }
  return resolveThemeByLocalTime();
};

const useThemeSettings = () => {
  const theme = useAppSelector((state) => state.roomSettings.theme);
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(updateTheme(resolveInitialTheme()));
  }, [dispatch]);

  useEffect(() => {
    if (theme === 'dark') {
      document.querySelector('body')?.classList.add('dark');
    } else {
      document.querySelector('body')?.classList.remove('dark');
    }
  }, [theme]);
};

export default useThemeSettings;
