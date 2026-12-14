import React from 'react';
import { useTranslation } from 'react-i18next';

import { useAppDispatch, useAppSelector } from '../../store';
import { updateTheme } from '../../store/slices/roomSettingsSlice';
import { SunIcon } from '../../assets/Icons/SunIcon';
import { MoonIcon } from '../../assets/Icons/MoonIcon';
import { getConfigValue } from '../../helpers/utils';

import { THEME_STORAGE_KEY } from '../../helpers/hooks/useThemeSettings';

const DarkThemeSwitcher = () => {
  const { t } = useTranslation();
  const theme = useAppSelector((state) => state.roomSettings.theme);
  const dispatch = useAppDispatch();

  const disableDarkMode = getConfigValue<boolean>('disableDarkMode', false, '');
  if (disableDarkMode) {
    return null;
  }

  const toggleDarkMode = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage failures in restricted WebViews.
    }
    dispatch(updateTheme(nextTheme));
  };

  return (
    <button
      type="button"
      onClick={toggleDarkMode}
      className="hidden sm:flex items-center shrink-0 h-7 w-7 md:w-auto justify-center focus-ring"
      aria-label={t('header.menus.toggle-theme').toString()}
    >
      <div className="bg-Gray-100 dark:bg-dark-secondary2 border border-Gray-200 dark:border-white/10 p-0.5 rounded-lg overflow-hidden hidden md:flex items-center cursor-pointer transition-colors duration-200">
        <div
          className={`item w-6 h-6 rounded-md transition-colors duration-200 flex items-center justify-center text-Gray-700 dark:text-gray-400 ${theme === 'light' ? 'bg-white text-Gray-950 shadow-xs' : ''}`}
        >
          <SunIcon />
        </div>
        <div
          className={`item w-6 h-6 rounded-md transition-colors duration-200 flex items-center justify-center text-Gray-700 dark:text-gray-400 ${theme === 'dark' ? 'bg-dark-primary text-white shadow-xs' : ''}`}
        >
          <MoonIcon />
        </div>
      </div>
      <div className="mobile flex md:hidden cursor-pointer items-center justify-center">
        {theme === 'dark' ? (
          <div className="moon w-7 h-7 rounded-lg flex items-center justify-center">
            <i className="pnm-moon text-sm text-gray-200" />
          </div>
        ) : (
          <div className="sun w-7 h-7 rounded-lg flex items-center justify-center">
            <i className="pnm-sun text-sm text-Gray-800" />
          </div>
        )}
      </div>
    </button>
  );
};

export default DarkThemeSwitcher;
