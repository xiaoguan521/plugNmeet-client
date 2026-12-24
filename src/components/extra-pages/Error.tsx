import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  isMeetingSdkWindow,
  requestCloseDesktopMeetingWindow,
} from '../../helpers/hooks/useLeaveGuard';

export interface IErrorPageProps {
  title: string;
  text: string;
  variant?: 'info' | 'error';
}

const ErrorPage = ({ title, text, variant = 'error' }: IErrorPageProps) => {
  const { t } = useTranslation();
  const [closeHint, setCloseHint] = useState(false);
  const closeHintTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isInfo = variant === 'info';

  useEffect(() => {
    return () => {
      if (closeHintTimerRef.current !== undefined) {
        clearTimeout(closeHintTimerRef.current);
      }
    };
  }, []);

  const handleCloseWindow = () => {
    if (isMeetingSdkWindow(window)) {
      requestCloseDesktopMeetingWindow();
      return;
    }
    window.close();
    // Browsers block window.close() on tabs not opened by script; show a gentle hint if still open.
    if (closeHintTimerRef.current !== undefined) {
      clearTimeout(closeHintTimerRef.current);
    }
    closeHintTimerRef.current = setTimeout(() => setCloseHint(true), 150);
  };

  return (
    <div
      id="errorPage"
      className="error-page h-screen w-full flex items-center justify-center relative p-4 bg-Gray-100 dark:bg-dark-primary"
    >
      <div
        className="overlay absolute w-full h-full top-0 start-0 bg-center dark:opacity-10"
        style={{
          backgroundImage: `url('data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100%25" height="100%25"%3E%3Cpattern id="bg" patternUnits="userSpaceOnUse" width="20" height="20"%3E%3Cg opacity="0.7"%3E%3Crect x="10" y="10" width="4" height="4" rx="2" fill="%23C2DAF2" /%3E%3C/g%3E%3C/pattern%3E%3Crect width="100%25" height="100%25" fill="url(%23bg)" /%3E%3C/svg%3E')`,
        }}
      ></div>
      <div
        role="alert"
        className="content relative z-20 w-full max-w-xl flex items-center min-h-64 3xl:min-h-80 text-center rounded-2xl border border-Gray-300 dark:border-Gray-800 overflow-hidden bg-Gray-50 dark:bg-dark-primary px-8 sm:px-10 py-10 shadow-lg"
      >
        <div className="inner w-full flex flex-col items-center">
          <div
            aria-hidden="true"
            className={`w-12 h-12 rounded-full flex items-center justify-center mb-5 ${
              isInfo
                ? 'bg-sky-500/15 text-sky-500 border border-sky-500/30'
                : 'bg-red-500/15 text-red-500 border border-red-500/30'
            }`}
          >
            {isInfo ? (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-6 h-6"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 10v6" strokeLinecap="round" />
                <circle cx="12" cy="7" r="1" fill="currentColor" stroke="none" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-6 h-6"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5" strokeLinecap="round" />
                <circle cx="12" cy="16.5" r="1" fill="currentColor" stroke="none" />
              </svg>
            )}
          </div>
          <h2 className="text-xl 3xl:text-2xl font-semibold text-Gray-950 dark:text-white mb-4 leading-snug">
            {title}
          </h2>
          <p className="wrap-break-word text-sm 3xl:text-base leading-6 text-Gray-700 dark:text-dark-text max-w-md">
            {text}
          </p>
          {isInfo && (
            <div className="mt-6 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={handleCloseWindow}
                className="px-5 py-2 rounded-lg bg-[#006EFF] hover:bg-[#1a7eff] text-white text-sm font-medium cursor-pointer transition-colors"
              >
                {t('app.close-page', { defaultValue: '关闭当前页面' })}
              </button>
              {closeHint && (
                <span className="text-xs text-Gray-500 dark:text-gray-400">
                  {t('app.close-tab-manually', { defaultValue: '请直接关闭当前浏览器标签页' })}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ErrorPage;
