import { useEffect } from 'react';

import { useAppDispatch } from '../../store';
import { updateTheme } from '../../store/slices/roomSettingsSlice';

export const THEME_STORAGE_KEY = 'pnm-theme-preference';

const useThemeSettings = () => {
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(updateTheme('dark'));
    document.querySelector('body')?.classList.add('dark');
  }, [dispatch]);
};

export default useThemeSettings;
