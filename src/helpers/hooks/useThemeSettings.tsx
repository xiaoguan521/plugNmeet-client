import { useEffect } from 'react';

import { useAppDispatch, useAppSelector } from '../../store';
import { updateTheme } from '../../store/slices/roomSettingsSlice';
import { getConfigValue } from '../utils';

const useThemeSettings = () => {
  const theme = useAppSelector((state) => state.roomSettings.theme);
  const dispatch = useAppDispatch();

  useEffect(() => {
    const disableDarkMode = getConfigValue<boolean>('disableDarkMode', false, '');
    if (disableDarkMode) {
      dispatch(updateTheme('light'));
      return;
    }

    // Default to dark theme (Tencent Meeting style); users can still toggle manually in header.
    dispatch(updateTheme('dark'));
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
