import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import zhCNTranslation from '../assets/locales/zh-CN/translation.json';

declare const IS_PRODUCTION: boolean;

i18n.use(initReactI18next).init({
  debug: !IS_PRODUCTION,
  lng: 'zh-CN',
  fallbackLng: 'zh-CN',
  supportedLngs: ['zh-CN'],
  resources: {
    'zh-CN': {
      translation: zhCNTranslation,
    },
  },
  interpolation: {
    escapeValue: false, // not needed for react as it escapes by default
  },
});

export default i18n;
