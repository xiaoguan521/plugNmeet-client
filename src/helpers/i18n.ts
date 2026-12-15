import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import HttpApi from 'i18next-http-backend';
import { getConfigValue } from './utils';

declare const IS_PRODUCTION: boolean;
declare const BUILD_TIME: number | undefined;
const assetPath = getConfigValue('staticAssetsPath', '/assets', 'STATIC_ASSETS_PATH');
const localeVersion = typeof BUILD_TIME !== 'undefined' ? `?v=${BUILD_TIME}` : '';

i18n
  .use(initReactI18next)
  .use(HttpApi)
  .init({
    debug: !IS_PRODUCTION,
    lng: 'zh-CN',
    fallbackLng: 'zh-CN',
    supportedLngs: ['zh-CN'],
    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    },
    backend: {
      loadPath: assetPath + '/locales/{{lng}}/{{ns}}.json' + localeVersion,
    },
  });

export default i18n;
