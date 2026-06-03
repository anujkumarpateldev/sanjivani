import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import hi from '../locales/hi/translation.json';
import en from '../locales/en/translation.json';

i18n.use(initReactI18next).init({
  resources: { hi: { translation: hi }, en: { translation: en } },
  lng: import.meta.env.VITE_DEFAULT_LANG || 'hi',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
