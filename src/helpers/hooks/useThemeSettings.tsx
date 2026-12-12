import { useEffect } from 'react';

import { useAppDispatch, useAppSelector } from '../../store';
import { updateTheme } from '../../store/slices/roomSettingsSlice';
import { getConfigValue } from '../utils';

export const THEME_STORAGE_KEY = 'pnm-theme-preference';

const useThemeSettings = () => {
  const theme = useAppSelector((state) => state.roomSettings.theme);
  const dispatch = useAppDispatch();

  useEffect(() => {
    const disableDarkMode = getConfigValue<boolean>('disableDarkMode', false, '');
    if (disableDarkMode) {
      dispatch(updateTheme('light'));
      return;
    }

    // Respect the user's last manual toggle; default to dark theme (Tencent Meeting style).
    let savedTheme: string | null = null;
    try {
      savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted WebViews.
    }
    dispatch(updateTheme(savedTheme === 'light' ? 'light' : 'dark'));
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
